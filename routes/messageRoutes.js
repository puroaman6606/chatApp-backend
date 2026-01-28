// backend/routes/messageRoutes.js
const express = require("express");
const { sendMessage, allMessages } = require("../controllers/messageControllers");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// Route to send a message
router.route("/").post(protect, sendMessage);

// Route to fetch all messages in a chat
router.route("/:chatId").get(protect, allMessages);

module.exports = router;