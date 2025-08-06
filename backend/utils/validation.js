import Joi from 'joi';

export const validateDocument = (file) => {
  if (!file) return 'No file provided';
  if (file.size > 50 * 1024 * 1024) return 'File too large (max 50MB)';
  if (!file.originalname) return 'Invalid filename';
  return null;
};

export const validateQuery = (query) => {
  const schema = Joi.string().min(1).max(1000).required();
  const { error } = schema.validate(query);
  return error ? error.details[0].message : null;
}; 