import { Request, Response } from "express";

// Store connected clients
let clients: Response[] = [];

// @desc    SSE Endpoint for Real-time App Sync
// @route   GET /api/events
// @access  Public
export const sseHandler = (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  
  // Flush headers immediately
  res.flushHeaders();
  
  // Add this client connection to our array
  clients.push(res);

  // Send an initial heartbeat to confirm connection
  res.write("data: {\"type\": \"connected\"}\n\n");

  // Remove client when connection drops
  req.on("close", () => {
    clients = clients.filter((client) => client !== res);
  });
};

// Internal function to broadcast events from other controllers
export const broadcastEvent = (eventType: string, payload: any) => {
  const dataString = JSON.stringify({ type: eventType, payload });
  
  clients.forEach((client) => {
    client.write(`data: ${dataString}\n\n`);
  });
};
