import { NextFunction, Request, Response } from "express";
import { ZodTypeAny } from "zod";
import { ValidationError } from "../lib/errors";

type RequestTarget = "body" | "query" | "params";

function createValidator(
  target: RequestTarget,
  schema: ZodTypeAny,
  errorMessage: string
) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req[target]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || undefined,
        message: issue.message,
      }));
      return next(new ValidationError(errorMessage, details));
    }

    (req as unknown as Record<RequestTarget, unknown>)[target] = parsed.data;
    return next();
  };
}

export function validateBody(schema: ZodTypeAny) {
  return createValidator(
    "body",
    schema,
    "One or more input parameters are invalid."
  );
}

export function validateQuery(schema: ZodTypeAny) {
  return createValidator("query", schema, "Invalid query parameters.");
}

export function validateParams(schema: ZodTypeAny) {
  return createValidator("params", schema, "Invalid route parameters.");
}
