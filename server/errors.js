// An error whose message is safe to show to the user.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

// Validate data with a zod schema or throw a friendly 400 error.
function validate(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.length ? `${issue.path.join('.')}: ` : '';
  throw new HttpError(400, `${field}${issue.message}`);
}

module.exports = { HttpError, validate };
