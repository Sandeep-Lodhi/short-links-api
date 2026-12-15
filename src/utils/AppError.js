// An error with an HTTP status. The error handler sends its message to the client.
export default class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
