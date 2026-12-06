import { type Request, type Response } from "express";
import bcrypt from "bcrypt";

import prisma from "../../prisma/client.ts";

import {
  type RegisterBody,
  type LoginBody,
  type RefreshBody,
} from "../validators/auth.validator.ts";

import {
  createAccessToken,
  createRefreshToken,
  verifyToken,
} from "../utils/jwt.ts";

export const register = async (
  req: Request<{}, {}, RegisterBody>,
  res: Response,
) => {
  const { username, email, password } = req.body;

  const userWithUsername = await prisma.user.findUnique({
    where: {
      username,
    },
  });
  if (userWithUsername) {
    return res.status(409).json({
      error: `Username or email already taken`,
    });
  }

  const userWithEmail = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (userWithEmail) {
    return res.status(409).json({
      error: `Username or email already taken`,
    });
  }

  const hashPassword = await bcrypt.hash(password, 10);

  const { user, refreshToken } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        ...req.body,
        password: hashPassword,
      },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
      },
    });

    const generatedRefreshToken = createRefreshToken(createdUser.id);

    await tx.refreshToken.create({
      data: {
        userId: createdUser.id,
        token: generatedRefreshToken,
      },
    });

    return {
      user: createdUser,
      refreshToken: generatedRefreshToken,
    };
  });

  const accessToken = createAccessToken(user.id);

  req.log.info({ userId: user.id }, "User registered");

  res.status(201).json({
    user,
    accessToken,
    refreshToken,
  });
};

export const login = async (req: Request<{}, {}, LoginBody>, res: Response) => {
  const { username, password } = req.body;
  const user = await prisma.user.findUnique({
    where: {
      username,
    },
  });

  if (!user) {
    req.log.warn({ username, reason: "user_not_found" }, "Failed login attempt");
    return res.status(401).json({
      error: `Invalid credentials`,
    });
  }
  const isValidPassword = await bcrypt.compare(password, user.password);
  if (!isValidPassword) {
    req.log.warn({ username, reason: "invalid_password" }, "Failed login attempt");
    return res.status(401).json({
      error: `Invalid credentials`,
    });
  }
  const accessToken = createAccessToken(user.id);
  const refreshToken = createRefreshToken(user.id);

  await prisma.refreshToken.upsert({
    where: {
      userId: user.id,
    },
    create: {
      userId: user.id,
      token: refreshToken,
    },
    update: {
      token: refreshToken,
    },
  });

  req.log.info({ userId: user.id }, "User logged in");

  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
    },
    accessToken,
    refreshToken,
  });
};

export const refresh = async (
  req: Request<{}, {}, RefreshBody>,
  res: Response,
) => {
  const { refreshToken: oldRefreshToken } = req.body;
  const { data, error } = verifyToken(oldRefreshToken);
  if (error || data.type !== "refresh") {
    return res.status(401).json({
      error: "refresh token invalid or expired",
    });
  }
  const storedToken = await prisma.refreshToken.findUnique({
    where: {
      token: oldRefreshToken,
    },
  });

  if (!storedToken) {
    return res.status(401).json({
      error: "Invalid refresh token",
    });
  }

  const accessToken = createAccessToken(storedToken.userId);
  const refreshToken = createRefreshToken(storedToken.userId);

  await prisma.refreshToken.update({
    where: {
      token: oldRefreshToken,
    },
    data: {
      token: refreshToken,
    },
  });

  res.json({
    accessToken,
    refreshToken,
  });
};

export const getMe = async (req: Request, res: Response) => {
  res.json(req.user);
}

export const logout = async (req: Request, res: Response) => {
  await prisma.refreshToken.deleteMany({
    where: {
      userId: req.user!.id
    }
  });
  res.status(204).send();
};