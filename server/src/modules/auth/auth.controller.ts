import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../db";
import { HttpError } from "../../middleware";
import { DEMO, resetDemoIfStale } from "../../lib/demo";
import {
  SESSION_COOKIE,
  SESSION_MS,
  hashPassword,
  hashToken,
  newToken,
  readSessionToken,
  verifyPassword,
} from "../../lib/auth";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));

const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email,
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(200),
});

const publicUser = (u: { id: string; name: string; email: string }) => ({ id: u.id, name: u.name, email: u.email });

async function startSession(res: Response, userId: string) {
  const token = newToken();
  await prisma.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) },
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MS,
    path: "/",
  });
}

export async function signup(req: Request, res: Response) {
  const data = signupSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) {
    throw new HttpError(409, "An account with this email already exists");
  }
  const user = await prisma.user.create({
    data: { name: data.name, email: data.email, passwordHash: await hashPassword(data.password) },
  });
  await startSession(res, user.id);
  res.status(201).json({ user: publicUser(user) });
}

export async function login(req: Request, res: Response) {
  const data = loginSchema.parse(req.body);
  if (data.email === DEMO.email) await resetDemoIfStale(prisma);
  const user = await prisma.user.findUnique({ where: { email: data.email } });
  if (!user || !(await verifyPassword(data.password, user.passwordHash))) {
    throw new HttpError(401, "Invalid email or password");
  }
  await startSession(res, user.id);
  res.json({ user: publicUser(user) });
}

export async function logout(req: Request, res: Response) {
  const token = readSessionToken(req);
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  res.clearCookie(SESSION_COOKIE, { path: "/" });
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  res.json({ user: publicUser(user) });
}
