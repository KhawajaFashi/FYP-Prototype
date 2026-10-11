import multer from 'multer';

export function createErrorHandler(logError) {
  return (error, _req, res, _next) => {
    let status = error.status || 500;
    if (error instanceof multer.MulterError) status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    if (status >= 500) logError(error);
    res.status(status).json({
      error: status >= 500 ? 'The backend could not complete this operation.' : error.message,
      code: error.code || 'REQUEST_FAILED'
    });
  };
}
