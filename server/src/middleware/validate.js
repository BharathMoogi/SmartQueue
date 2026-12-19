/**
 * Validates req.body against a Zod schema.
 * On success, replaces req.body with the parsed (trimmed/transformed) data.
 */
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(result.error);
    }
    req.body = result.data;
    return next();
  };
}
