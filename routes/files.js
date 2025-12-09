const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");
const { protect } = require("../middleware/authMiddleware");
const FileFolder = require("../models/FileFolder");
const {
  uploadSingle,
  uploadMultiple,
} = require("../middleware/uploadMiddleware");

// Helper function to delete folder recursively
const deleteFolderRecursive = async (folderId, userId) => {
  // Find all items in this folder
  const children = await FileFolder.find({
    parent: folderId,
    user: userId,
  });

  // Recursively delete children
  for (const child of children) {
    if (child.type === "folder") {
      await deleteFolderRecursive(child._id, userId);
    } else {
      // Delete physical file
      if (child.path && fs.existsSync(child.path)) {
        fs.unlinkSync(child.path);
      }
      await FileFolder.deleteOne({ _id: child._id, user: userId });
    }
  }

  // Delete the folder itself
  await FileFolder.deleteOne({ _id: folderId, user: userId });
};

// Helper function to get file stats
const getFileStats = (filePath) => {
  try {
    const stats = fs.statSync(filePath);
    return {
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
    };
  } catch (error) {
    return null;
  }
};

//  Get all files/folders for current user

router.get("/", protect, async (req, res) => {
  try {
    const { parent = null, type, starred, trashed, search } = req.query;

    let query = { user: req.user._id };

    // Filter by parent
    if (parent === "null" || parent === "root") {
      query.parent = null;
    } else if (parent) {
      query.parent = parent;
    }

    // Filter by type
    if (type) {
      query.type = type;
    }

    // Filter by starred
    if (starred === "true") {
      query.isStarred = true;
    }

    // Filter by trashed
    if (trashed === "true") {
      query.isTrashed = true;
    } else {
      query.isTrashed = false; // Default: show non-trashed items
    }

    // Search by name
    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    const items = await FileFolder.find(query)
      .sort({ type: -1, name: 1 }) // Folders first (-1), then files
      .lean();

    // Add icon and formatted size to each item
    const itemsWithDetails = items.map((item) => {
      const itemWithDetails = { ...item };

      // Add icon
      if (item.type === "folder") {
        itemWithDetails.icon = "folder";
      } else {
        const extension = item.name.split(".").pop().toLowerCase();
        const icons = {
          pdf: "pdf",
          doc: "word",
          docx: "word",
          txt: "text",
          jpg: "image",
          jpeg: "image",
          png: "image",
          gif: "image",
          mp4: "video",
          mp3: "audio",
          zip: "archive",
          rar: "archive",
        };
        itemWithDetails.icon = icons[extension] || "file";
      }

      // Format size
      if (item.size) {
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = parseInt(Math.floor(Math.log(item.size) / Math.log(1024)));
        itemWithDetails.formattedSize =
          i === 0
            ? item.size + " " + sizes[i]
            : (item.size / Math.pow(1024, i)).toFixed(1) + " " + sizes[i];
      }

      return itemWithDetails;
    });

    res.status(200).json({
      success: true,
      count: items.length,
      data: itemsWithDetails,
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

    // Check if folder with same name already exists in same location
    const existingFolder = await FileFolder.findOne({
      user: req.user._id,
      parent: parent,
      name: name.trim(),
      type: "folder",
      isTrashed: false,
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

//  Upload a file

router.post("/upload", protect, uploadSingle, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const { parent = null } = req.body;
    const originalName = req.file.originalname;
    const fileName = req.file.filename;
    const filePath = req.file.path;
    const fileSize = req.file.size;
    const mimeType = req.file.mimetype;

    // Extract file name without extension for duplicate check
    const nameWithoutExt =
      originalName.lastIndexOf(".") !== -1
        ? originalName.substring(0, originalName.lastIndexOf("."))
        : originalName;

    // Check if file with same name already exists in same location
    const existingFile = await FileFolder.findOne({
      user: req.user._id,
      parent: parent,
      name: originalName,
      type: "file",
      isTrashed: false,
    });

    if (existingFile) {
      // Delete the uploaded file since it's a duplicate
      fs.unlinkSync(filePath);

      return res.status(400).json({
        success: false,
        message: "A file with this name already exists in this location",
      });
    }

    // Create file record
    const file = await FileFolder.create({
      name: originalName,
      originalName: originalName,
      type: "file",
      path: filePath,
      size: fileSize,
      mimeType: mimeType,
      parent: parent,
      user: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      data: file,
    });
  } catch (error) {
    // Clean up uploaded file if error occurred
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    console.error("Upload error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

// Upload multiple files

router.post("/upload-multiple", protect, uploadMultiple, async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No files uploaded",
      });
    }

    const { parent = null } = req.body;
    const uploadedFiles = [];
    const errors = [];

    // Process each file
    for (const file of req.files) {
      try {
        const originalName = file.originalname;
        const fileName = file.filename;
        const filePath = file.path;
        const fileSize = file.size;
        const mimeType = file.mimetype;

        // Check for duplicates
        const existingFile = await FileFolder.findOne({
          user: req.user._id,
          parent: parent,
          name: originalName,
          type: "file",
          isTrashed: false,
        });

        if (existingFile) {
          // Delete the uploaded file since it's a duplicate
          fs.unlinkSync(filePath);
          errors.push(`${originalName}: Already exists`);
          continue;
        }

        // Create file record
        const fileRecord = await FileFolder.create({
          name: originalName,
          originalName: originalName,
          type: "file",
          path: filePath,
          size: fileSize,
          mimeType: mimeType,
          parent: parent,
          user: req.user._id,
        });

        uploadedFiles.push(fileRecord);
      } catch (fileError) {
        errors.push(`${file.originalname}: ${fileError.message}`);
      }
    }

    res.status(201).json({
      success: true,
      message: `Uploaded ${uploadedFiles.length} file(s)`,
      data: uploadedFiles,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    // Clean up all uploaded files if error occurred
    if (req.files) {
      req.files.forEach((file) => {
        if (file.path && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }

    console.error("Multiple upload error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

// @desc    Get single file/folder by ID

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

    // Add additional file info if it's a file
    let fileDetails = item.toObject();

    if (item.type === "file" && item.path && fs.existsSync(item.path)) {
      const stats = getFileStats(item.path);
      if (stats) {
        fileDetails.stats = stats;
      }

      // Format size
      if (item.size) {
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = parseInt(Math.floor(Math.log(item.size) / Math.log(1024)));
        fileDetails.formattedSize =
          i === 0
            ? item.size + " " + sizes[i]
            : (item.size / Math.pow(1024, i)).toFixed(1) + " " + sizes[i];
      }
    }

    res.status(200).json({
      success: true,
      data: fileDetails,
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

//   Download a file
router.get("/download/:id", protect, async (req, res) => {
  try {
    const item = await FileFolder.findOne({
      _id: req.params.id,
      user: req.user._id,
      type: "file",
    });

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "File not found",
      });
    }

    if (!item.path || !fs.existsSync(item.path)) {
      return res.status(404).json({
        success: false,
        message: "File not found on server",
      });
    }

    // Set headers for download
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${item.originalName}"`
    );
    res.setHeader("Content-Type", item.mimeType || "application/octet-stream");
    res.setHeader("Content-Length", item.size);

    // Stream the file
    const fileStream = fs.createReadStream(item.path);
    fileStream.pipe(res);
  } catch (error) {
    console.error("Download error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

// Update file/folder (rename, star, trash, restore)
router.put("/:id", protect, async (req, res) => {
  try {
    const { name, isStarred, isTrashed } = req.body;

    // Find item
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

    let updateMessage = "Item updated successfully";

    // Handle rename
    if (name !== undefined && name.trim() !== "") {
      if (name.trim() !== item.name) {
        // Check if name already exists in same location
        const existingItem = await FileFolder.findOne({
          user: req.user._id,
          parent: item.parent,
          name: name.trim(),
          type: item.type,
          _id: { $ne: item._id },
          isTrashed: false,
        });

        if (existingItem) {
          return res.status(400).json({
            success: false,
            message: `A ${item.type} with this name already exists in this location`,
          });
        }

        item.name = name.trim();
        updateMessage = `${
          item.type === "folder" ? "Folder" : "File"
        } renamed successfully`;
      }
    }

    // Handle star/unstar
    if (isStarred !== undefined) {
      item.isStarred = isStarred;
      updateMessage = isStarred ? "Item starred" : "Item unstarred";
    }

    // Handle trash/restore
    if (isTrashed !== undefined) {
      item.isTrashed = isTrashed;
      item.trashedAt = isTrashed ? new Date() : null;

      if (isTrashed) {
        updateMessage = "Item moved to trash";
      } else {
        updateMessage = "Item restored from trash";
      }
    }

    await item.save();

    res.status(200).json({
      success: true,
      message: updateMessage,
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

// @desc    Delete file/folder (permanently)

router.delete("/:id", protect, async (req, res) => {
  try {
    const { force = false } = req.query; // Force delete from trash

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

    // If item is in trash or force delete is true, delete permanently
    if (item.isTrashed || force === "true") {
      if (item.type === "folder") {
        // Recursively delete folder and contents
        await deleteFolderRecursive(item._id, req.user._id);
      } else {
        // Delete file
        if (item.path && fs.existsSync(item.path)) {
          fs.unlinkSync(item.path);
        }
        await FileFolder.deleteOne({ _id: item._id, user: req.user._id });
      }

      res.status(200).json({
        success: true,
        message: `${
          item.type === "folder" ? "Folder" : "File"
        } deleted permanently`,
      });
    } else {
      // Move to trash
      item.isTrashed = true;
      item.trashedAt = new Date();
      await item.save();

      res.status(200).json({
        success: true,
        message: `${item.type === "folder" ? "Folder" : "File"} moved to trash`,
      });
    }
  } catch (error) {
    console.error("Delete item error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

// @desc    Empty trash (delete all trashed items)

router.delete("/trash/empty", protect, async (req, res) => {
  try {
    // Find all trashed items for this user
    const trashedItems = await FileFolder.find({
      user: req.user._id,
      isTrashed: true,
    });

    let deletedFiles = 0;
    let deletedFolders = 0;

    // Delete each item
    for (const item of trashedItems) {
      if (item.type === "folder") {
        await deleteFolderRecursive(item._id, req.user._id);
        deletedFolders++;
      } else {
        if (item.path && fs.existsSync(item.path)) {
          fs.unlinkSync(item.path);
        }
        await FileFolder.deleteOne({ _id: item._id, user: req.user._id });
        deletedFiles++;
      }
    }

    res.status(200).json({
      success: true,
      message: "Trash emptied successfully",
      data: {
        deletedFiles,
        deletedFolders,
        total: deletedFiles + deletedFolders,
      },
    });
  } catch (error) {
    console.error("Empty trash error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

// @desc    Get breadcrumb path for a file/folder

router.get("/breadcrumb/:id", protect, async (req, res) => {
  try {
    const breadcrumb = [];
    let currentId = req.params.id;

    // Handle root case
    if (currentId === "null" || currentId === "root") {
      breadcrumb.push({
        id: null,
        name: "Home",
      });

      return res.status(200).json({
        success: true,
        data: breadcrumb,
      });
    }

    // Traverse up the tree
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

    // Add root at the beginning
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

// @desc    Get storage statistics for user

router.get("/stats/storage", protect, async (req, res) => {
  try {
    // Get all files for the user (not trashed)
    const files = await FileFolder.find({
      user: req.user._id,
      type: "file",
      isTrashed: false,
    });

    // Calculate total storage used
    const totalSize = files.reduce((sum, file) => sum + (file.size || 0), 0);

    // Count files and folders
    const fileCount = await FileFolder.countDocuments({
      user: req.user._id,
      type: "file",
      isTrashed: false,
    });

    const folderCount = await FileFolder.countDocuments({
      user: req.user._id,
      type: "folder",
      isTrashed: false,
    });

    // Count trashed items
    const trashedCount = await FileFolder.countDocuments({
      user: req.user._id,
      isTrashed: true,
    });

    // Format size
    const formatSize = (bytes) => {
      const sizes = ["Bytes", "KB", "MB", "GB"];
      if (bytes === 0) return "0 Bytes";
      const i = parseInt(Math.floor(Math.log(bytes) / Math.log(1024)));
      return i === 0
        ? bytes + " " + sizes[i]
        : (bytes / Math.pow(1024, i)).toFixed(1) + " " + sizes[i];
    };

    res.status(200).json({
      success: true,
      data: {
        totalSize,
        formattedSize: formatSize(totalSize),
        fileCount,
        folderCount,
        trashedCount,
        storageLimit: 10 * 1024 * 1024 * 1024, // 10GB example limit
        storageUsedPercentage: Math.min(
          (totalSize / (10 * 1024 * 1024 * 1024)) * 100,
          100
        ),
      },
    });
  } catch (error) {
    console.error("Stats error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
});

module.exports = router;
