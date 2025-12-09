const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./config/db");

// Load environment variables
dotenv.config();

// Connect to database
connectDB();

// Import routes
const authRoutes = require("./routes/auth");
const fileRoutes = require("./routes/files");

// Initialize Express app
const app = express();

//Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/files", fileRoutes);

// Basic route for testing
app.get("/", (req, res) => {
  res.json({
    message: "Data Drive System API is running!",
    endpoints: {
      auth: {
        register: "POST /api/auth/register",
        login: "POST /api/auth/login",
        getCurrentUser: "GET /api/auth/me (protected)",
      },
      files: {
        getAll: "GET /api/files (protected)",
        createFolder: "POST /api/files/folder (protected)",
        getSingle: "GET /api/files/:id (protected)",
        update: "PUT /api/files/:id (protected)",
        delete: "DELETE /api/files/:id (protected)",
        breadcrumb: "GET /api/files/breadcrumb/:id (protected)",
      },
    },
  });
});

// Handle 404 errors
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("Server error:", err.stack);
  res.status(500).json({
    success: false,
    message: "Internal server error",
    error: process.env.NODE_ENV === "development" ? err.message : undefined,
  });
});

// Define PORT
const PORT = process.env.PORT || 5000;

//Start server
app.listen(PORT, () => {
  console.log(`Server running on port http://localhost:${PORT}`);
});
