import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/jwt";
import prisma from "../config/db";

export interface AuthRequest extends Request {
  user?: any;
}

export const protect = async (req: AuthRequest, res: Response, next: NextFunction) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded: any = verifyToken(token);

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, name: true, email: true },
      });

      if (!user) {
        return res.status(401).json({ error: "Not authorized, user not found" });
      }

      req.user = user;
      next();
    } catch (error) {
      return res.status(401).json({ error: "Not authorized, invalid token" });
    }
  } else {
    return res.status(401).json({ error: "Not authorized, no token provided" });
  }
};
