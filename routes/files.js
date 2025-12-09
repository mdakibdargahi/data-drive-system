const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const FileFolder = require("../models/FileFolder");

//Get all files/folders
router.get("/", protect, async (req, res) => {
  try {
    const { parent, type } = req.query;
    let query = { user: req.user._id };

    // Filter by parent (null for root items)
    if (parent === "null" || parent === undefined) {
      query.parent = null;
    } else if (parent) {
      query.parent = parent;
    }

    // Filter by type (file/folder)
    if (type) {
      query.type = type;
    }
    const items = await FileFolder.find(query)
      .sort({ type: 1, name: 1 }) // Folders first, then files
      .lean();

    res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    console.error("Get files error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

//Create a new folder
router.post("/folder", protect, async (req, res) => {
  try {
    const { name, parent = null } = req.body;
    if (!name || name.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Folder name is required",
      });
    }
    // Checking if folder with same name already exists in same location
    const existingFolder = await FileFolder.findOne({
      user: req.user._id,
      parent: parent,
      name: name.trim(),
      type: "folder",
    });
    if (existingFolder) {
      return res.status(400).json({
        success: false,
        message: "A folder with this name already exists in this location",
      });
    }
    // Create folder
    const folder = await FileFolder.create({
      name: name.trim(),
      type: "folder",
      parent: parent,
      user: req.user._id,
    });
    res.status(201).json({
      success: true,
      message: "Folder created successfully",
      data: folder,
    });
  } catch (error) {
    console.error("Create folder error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

//Get single file/folder
router.get("/:id", protect, async (req, res) => {
  try {
    const item = await FileFolder.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!item) {
      return res.status(404).json({
        success: false,
        message: "File or folder not found",
      });
    }
    res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    console.error("Get item error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

//Update file/folder
router.put("/:id", protect, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || name.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Name is required",
      });
    }
    const item = await FileFolder.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!item) {
      return res.status(404).json({
        success: false,
        message: "File or folder not found",
      });
    }
    // Check if name already exists in same location
    if (name.trim() !== item.name) {
      const existingItem = await FileFolder.findOne({
        user: req.user._id,
        parent: item.parent,
        name: name.trim(),
        type: item.type,
        _id: { $ne: item._id }, // Exclude current item
      });
      if (existingItem) {
        return res.status(400).json({
          success: false,
          message: `A ${item.type} with this name already exists in this location`,
        });
      }
    }

    // Update item
    item.name = name.trim();
    await item.save();

    res.status(200).json({
      success: true,
      message: `${
        item.type === "folder" ? "Folder" : "File"
      } renamed successfully`,
      data: item,
    });
  } catch (error) {
    console.error("Update item error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

//Delete file/folder
router.delete("/:id", protect, async (req, res) => {
  try {
    const item = await FileFolder.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "File or folder not found",
      });
    }

    // If it's a folder, check if it's empty
    if (item.type === "folder") {
      const hasChildren = await FileFolder.exists({
        parent: item._id,
        user: req.user._id,
      });

      if (hasChildren) {
        return res.status(400).json({
          success: false,
          message: "Folder is not empty. Please delete contents first.",
        });
      }
    }

    // Delete item
    await FileFolder.deleteOne({ _id: item._id });

    res.status(200).json({
      success: true,
      message: `${
        item.type === "folder" ? "Folder" : "File"
      } deleted successfully`,
    });
  } catch (error) {
    console.error("Delete item error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});
//Get breadcrumb path for a file/folder
router.get("/breadcrumb/:id", protect, async (req, res) => {
  try {
    const breadcrumb = [];
    let currentId = req.params.id;

    while (currentId && currentId !== "null") {
      const item = await FileFolder.findOne({
        _id: currentId,
        user: req.user._id,
      }).select("name parent");

      if (!item) break;

      breadcrumb.unshift({
        id: item._id,
        name: item.name,
      });

      currentId = item.parent;
    }

    // Add root
    breadcrumb.unshift({
      id: null,
      name: "Home",
    });

    res.status(200).json({
      success: true,
      data: breadcrumb,
    });
  } catch (error) {
    console.error("Breadcrumb error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

module.exports = router;
