const io = require("socket.io")(4000, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

const activeShareCodes = new Map();

io.on("connection", (socket) => {
    const { roomId } = socket.handshake.query;
    console.log(`User connected: ${socket.id} (Room: ${roomId})`);

    if (roomId && roomId !== "pending") {
        socket.join(roomId);
        socket.to(roomId).emit("request_current_state");
    }

    if (roomId) socket.join(roomId);

    // 1. Real-time Drawing Updates
    socket.on("drawing_update", ({ elements, roomId }) => {
        socket.to(roomId).emit("receive_drawing_update", elements);
    });

    // 2. Share Logic: Owner generates a code
    socket.on("share_drawing", ({ drawingData, roomId }) => {
        const shareCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        activeShareCodes.set(shareCode, {
            ownerId: socket.id, // We need this to target the owner later
            data: drawingData,
            roomId
        });
        console.log(`Room ${roomId} generated code: ${shareCode}`);
        socket.emit("share_code_generated", { shareCode });
    });

    // 3. Join Logic: Joiner enters code
    socket.on("join_by_code", (code) => {
        const session = activeShareCodes.get(code);
        if (session) {
            socket.join(session.roomId);
            console.log(`Joiner ${socket.id} used code ${code}.`);

            // Ask owner to sync
            io.to(session.roomId).emit("request_current_state");

            socket.emit("initial_state_received", {
                drawingData: session.data,
                roomId: session.roomId
            });
        }
    });

    // 4. The Handshake: Owner provides the "Truth"
    socket.on("provide_current_state", ({ drawingData, roomId }) => {
        // Update cache
        for (let [code, session] of activeShareCodes.entries()) {
            if (session.roomId === roomId) session.data = drawingData;
        }
        // Use io.to(roomId) to ensure EVERYONE (including the new guy) gets it
        io.to(roomId).emit("initial_state_received", { drawingData });
    });

    socket.on("disconnect", () => console.log(`Disconnected: ${socket.id}`));
});

console.log("Excalidraw Collab Server running on port 4000");