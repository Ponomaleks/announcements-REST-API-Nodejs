import pino from "pino";

const isDev = process.env.NODE_ENV !== "production";

const logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
  redact: ["req.headers.authorization", "req.headers.cookie"],
  ...(isDev && {
    transport: {
      target: "pino-pretty",
    },
  }),
});

export default logger;
