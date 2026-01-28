// backend/routes/chatRoutes.js
const express = require("express");
const { accessChat, fetchChats } = require("../controllers/chatControllers");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// Only logged in users can access these routes
router.route("/").post(protect, accessChat);
router.route("/").get(protect, fetchChats);

module.exports = router;