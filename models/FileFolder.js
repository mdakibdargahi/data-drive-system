const mongoose = require("mongoose");

const FileFolderSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please provide a name"],
    trim: true,
  },
  type: {
    type: String,
    enum: ["file", "folder"],
    required: true,
  },
  // For files only
  originalName: {
    type: String,
    default: "",
  },
  path: {
    type: String,
    default: "",
  },
  size: {
    type: Number,
    default: 0,
  },
  mimeType: {
    type: String,
    default: "",
  },
  extension: {
    type: String,
    default: "",
  },
  parent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "FileFolder",
    default: null,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  isStarred: {
    type: Boolean,
    default: false,
  },
  isTrashed: {
    type: Boolean,
    default: false,
  },
  trashedAt: {
    type: Date,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Update the updatedAt field on save
FileFolderSchema.pre("save", async function () {
  this.updatedAt = Date.now();
  // Set extension for files
  if (this.type === "file" && this.name) {
    const lastDotIndex = this.name.lastIndexOf(".");
    if (lastDotIndex !== -1) {
      this.extension = this.name.substring(lastDotIndex + 1).toLowerCase();
    }
  }
});

// Create indexes for better query performance
FileFolderSchema.index({ user: 1, parent: 1 });
FileFolderSchema.index({ user: 1, type: 1 });
FileFolderSchema.index({ user: 1, isTrashed: 1 });
FileFolderSchema.index({ user: 1, isStarred: 1 });

// Virtual for getting file icon based on extension
FileFolderSchema.virtual("icon").get(function () {
  if (this.type === "folder") {
    return "folder";
  }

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

  return icons[this.extension] || "file";
});
// Set toJSON to include virtuals
FileFolderSchema.set("toJSON", { virtuals: true });
FileFolderSchema.set("toObject", { virtuals: true });

module.exports = mongoose.model("FileFolder", FileFolderSchema);
