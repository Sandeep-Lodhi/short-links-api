import AppError from '../utils/AppError.js';

// Validates one part of the request with a Joi schema and stores the clean value on req.valid.
// (In Express 5 req.query is read-only, so the result is not written back to the request.)
const validate = (schema, source = 'body') => (req, _res, next) => {
  const { value, error } = schema.validate(req[source] ?? {}, { abortEarly: false, stripUnknown: true });
  if (error) {
    throw new AppError(400, 'Validation failed', error.details.map((d) => ({ field: d.path.join('.'), message: d.message })));
  }
  req.valid = { ...req.valid, [source]: value };
  next();
};

export default validate;
