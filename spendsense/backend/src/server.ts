import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes";
import transactionRoutes from "./routes/transactionRoutes";
import uploadRoutes from "./routes/uploadRoutes";
import insightRoutes from "./routes/insightRoutes";
import splitRoutes from "./routes/splitRoutes";
import webhookRoutes from "./routes/webhookRoutes";
import eventRoutes from "./routes/eventRoutes";
import aiRoutes from "./routes/aiRoutes";
import squadRoutes from "./routes/squadRoutes";
import { errorHandler } from "./middleware/error";

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '5000', 10);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per `window` (here, per 15 minutes)
});

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(limiter);

app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/insights", insightRoutes);
app.use("/api/splits", splitRoutes);
app.use("/api/webhooks", webhookRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/squads", squadRoutes);

app.get("/", (req, res) => {
  res.json({ message: "SpendSense API is running!" });
});

app.use(errorHandler);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running on port ${PORT} (Bound to 0.0.0.0)`);
});
