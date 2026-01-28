// // backend/server.js
// const express = require("express");
// const dotenv = require("dotenv");
// const connectDB = require("./config/db");
// const cors = require("cors");

// const userRoutes = require("./routes/userRoutes");
// const { notFound, errorHandler } = require("./middleware/errorMiddleware");
// const chatRoutes = require("./routes/chatRoutes");
// const messageRoutes = require("./routes/messageRoutes");
// // Load env vars
// dotenv.config();

// // Connect to Database
// connectDB();

// const app = express();

// // Middleware to accept JSON data
// app.use(express.json()); 
// app.use(cors());

// // Basic Route to check if server is working
// app.get("/", (req, res) => {
//   res.send("API is running successfully");
// });

// // --- ROUTES ---
// app.use("/api/user", userRoutes); // <--- Use Routes
// app.use("/api/chat", chatRoutes);
// app.use("/api/message", messageRoutes);

// app.use(notFound);    // <--- Enable here
// app.use(errorHandler); // <--- Enable here

// const PORT = process.env.PORT || 5000;

// // 1. Capture the server instance
// const server = app.listen(PORT, console.log(`Server started on PORT ${PORT}`));

// // 2. Initialize Socket.IO
// const io = require("socket.io")(server, {
//   pingTimeout: 60000, // Close connection if user is silent for 60s to save bandwidth
//   cors: {
//     origin: ["http://localhost:5173", "http://192.168.1.5:5173", "http://10.87.223.217:5173"], // URL of your Frontend
//     // origin: "http://localhost:3000", // Use this if you are using Create React App
//   },
// });

// io.on("connection", (socket) => {
//   console.log("Connected to socket.io");

//   // A. Setup: User joins their own room (so we can send them personal notifications)
//   socket.on("setup", (userData) => {
//     socket.join(userData._id);
//     socket.emit("connected");
//   });

//   // B. Join Chat: User joins a specific Chat Room
//   socket.on("join chat", (room) => {
//     socket.join(room);
//     console.log("User Joined Room: " + room);
//   });

//   // C. Send Message: When User A sends a message...
//   socket.on("new message", (newMessageRecieved) => {
//     var chat = newMessageRecieved.chat;

//     if (!chat.users) return console.log("chat.users not defined");

//     // ...send it to everyone in that room EXCEPT the sender
//     chat.users.forEach((user) => {
//       if (user._id == newMessageRecieved.sender._id) return;
//        const recipientId = String(user._id);
//       console.log("Sending to room: " + recipientId);
//       socket.in(user._id).emit("message received", newMessageRecieved);
//     });
//   });

//   // D. Cleanup: Off setup
//   socket.off("setup", () => {
//     console.log("USER DISCONNECTED");
//     socket.leave(userData._id);
//   });
// });

const express = require("express");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const cors = require("cors");
const { createClient } = require("redis"); // 1. Import Redis

const userRoutes = require("./routes/userRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const chatRoutes = require("./routes/chatRoutes");
const messageRoutes = require("./routes/messageRoutes");

dotenv.config();
connectDB();
const app = express();

app.use(express.json()); 
app.use(cors());

app.use("/api/user", userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/message", messageRoutes);
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, console.log(`Server started on PORT ${PORT}`));

// --- 2. REDIS CONNECTION SETUP ---
const redisClient = createClient({
  url: process.env.REDIS_URL, // Uses the Cloud URL from .env
  socket: {
    connectTimeout: 50000,
  }
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));

(async () => {
  await redisClient.connect();
  console.log("Connected to Redis Cloud...");
})();
// --------------------------------

const io = require("socket.io")(server, {
  pingTimeout: 60000,
  cors: {
    origin: "*",
  },
});

io.on("connection", (socket) => {
  // A. SETUP (User Connects)
  socket.on("setup", async (userData) => { 
    socket.join(userData._id);
    socket.userData = userData; 

    // REDIS: Set user as online (Key: "online:USERID", Value: "true")
    await redisClient.set(`online:${userData._id}`, "true");

    socket.broadcast.emit("user-online", userData._id);
    socket.emit("connected");
  });

  // B. CHECK ONLINE STATUS
  socket.on("check-online", async (userId) => { 
    const status = await redisClient.get(`online:${userId}`);
    socket.emit("online-status", { userId, isOnline: status === "true" });
  });

  // Standard Socket Logic...
  socket.on("join chat", (room) => {
    socket.join(room);
  });

  socket.on("new message", (newMessageRecieved) => {
    var chat = newMessageRecieved.chat;
    if (!chat.users) return console.log("chat.users not defined");

    chat.users.forEach((user) => {
      if (user._id == newMessageRecieved.sender._id) return;
      socket.in(String(user._id)).emit("message received", newMessageRecieved);
    });
  });


  // D. TYPING INDICATORS
  socket.on("typing", (room) => socket.in(room).emit("typing"));
  socket.on("stop typing", (room) => socket.in(room).emit("stop typing"));


  // C. DISCONNECT
  socket.on("disconnect", async () => { 
    if (socket.userData) {
      // REDIS: Remove the key
      await redisClient.del(`online:${socket.userData._id}`);
      
      socket.leave(socket.userData._id);
      socket.broadcast.emit("user-offline", socket.userData._id);
    }
  });
});