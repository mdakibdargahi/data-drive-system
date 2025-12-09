const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please provide a name"],
    trim: true,
    maxlength: [50, "Name cannot be more than 50 characters"],
  },
  email: {
    type: String,
    required: [true, "Please provide an email"],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      "Please provide a valid email address",
    ],
  },
  password: {
    type: String,
    required: [true, "Please provide a password"],
    minlength: [6, "Password must be at least 6 characters"],
    select: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Hash password before saving
UserSchema.pre('save', async function() {
  // Only hash if password was modified
  if (!this.isModified('password')) {
    return ;
  }
  
  try {
    // Generate salt
    const salt = await bcrypt.genSalt(10);
    // Hash password with salt
    this.password = await bcrypt.hash(this.password, salt);
    ;
  } catch (error) {
    throw new Error(err);
  }
});
// UserSchema.pre("save", function (next) {
//   console.log("PRE-SAVE HOOK CALLED"); // Debug log
  
//   // Only hash the password if it's modified (or new)
//   if (!this.isModified("password")) {
//     console.log("Password not modified, skipping hash"); // Debug log
//     return next();
//   }

//   console.log("Hashing password..."); // Debug log
  
//   // Hash password
//   bcrypt.genSalt(10, (err, salt) => {
//     if (err) {
//       console.error("Error generating salt:", err); // Debug log
//       return next(err);
//     }

//     bcrypt.hash(this.password, salt, (err, hash) => {
//       if (err) {
//         console.error("Error hashing password:", err); // Debug log
//         return next(err);
//       }
//       console.log("Password hashed successfully"); // Debug log
//       this.password = hash;
//       next();
//     });
//   });
// });
// UserSchema.pre("save", async function (next) {
//   console.log("PRE-SAVE HOOK CALLED");
//   // Only hash the password if it's modified or new
//   if (!this.isModified("password") && !this.isNew) {
//     console.log("Password not modified, skipping hash");
//     return next();
//   }

//   try {
//     // Generate salt
//     console.log("Hashing password...");
//     const salt = await bcrypt.genSalt(10);
//     // Hash the password
//     this.password = await bcrypt.hash(this.password, salt);
//     console.log("Password hashed successfully");
//     next();
//   } catch (error) {
//     next(error);
//   }
// });

// Compare password method
UserSchema.methods.comparePassword = async function (candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error(error);
  }
};

module.exports = mongoose.model("User", UserSchema);
