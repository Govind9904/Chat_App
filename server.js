const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const users = {};
const conversations = new Map();

function conversationKey(a, b) {
    return [a, b].sort().join("|");
}

function storeMessage(fromId, toId, sender, message) {
    const key = conversationKey(fromId, toId);
    const list = conversations.get(key) || [];
    list.push({
        fromId,
        toId,
        sender,
        message,
        ts: Date.now()
    });
    if (list.length > 200) {
        list.shift();
    }
    conversations.set(key, list);
}

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("join", (username) => {

        const cleanName = String(username || "User").trim() || "User";
        users[socket.id] = cleanName;

        console.log("User joined:", socket.id, cleanName);
        io.emit("user-list", users);
    });

    socket.on("private-message", (data, ack) => {
        const message = String(data.message || "").trim();
        if (!message || !data.to) {
            if (typeof ack === "function") {
                ack({ ok: false, reason: "missing-message-or-target" });
            }
            return;
        }

        storeMessage(socket.id, data.to, users[socket.id], message);
        console.log("Message:", users[socket.id], "->", data.to, message);

        io.to(data.to).emit("receive-message", {
            sender: users[socket.id],
            senderId: socket.id,
            message,
            ts: Date.now()
        });
        if (typeof ack === "function") {
            ack({ ok: true });
        }

    });

    socket.on("load-history", (data) => {
        if (!data || !data.withId) return;
        const key = conversationKey(socket.id, data.withId);
        const messages = conversations.get(key) || [];
        socket.emit("history", { withId: data.withId, messages });
    });

    socket.on("disconnect", () => {

        console.log("Client disconnected:", socket.id);
        delete users[socket.id];

        io.emit("user-list", users);

    });

});

server.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});
