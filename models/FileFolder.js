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
FileFolderSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

// Createing index for better query performance
FileFolderSchema.index({ user: 1, parent: 1 });
FileFolderSchema.index({ user: 1, type: 1 });

module.exports = mongoose.model("FileFolder", FileFolderSchema);
