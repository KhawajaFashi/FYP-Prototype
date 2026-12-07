import multer from 'multer';

const plannerMessages={MODEL_TIMEOUT:'The local AI model exceeded its time limit. No new plan was saved.',MODEL_UNAVAILABLE:'The configured local AI model is not installed.',OLLAMA_UNAVAILABLE:'Local Ollama is unavailable. Start Ollama and retry.',PLANNER_UNAVAILABLE:'The local planning service is unavailable or timed out. Check the planner and Ollama.',MODEL_RESPONSE_INVALID:'The local model returned an incomplete or invalid proposal. No new plan was saved.',PLAN_PROVIDER_RESPONSE:'The local planning service returned an unreadable response.',PLANNER_BUSY:'Another local plan is being generated. Wait for it to finish.'};

export function createErrorHandler(logError) {
  return (error, _req, res, _next) => {
    let status = error.status || 500;
    if (error instanceof multer.MulterError) status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    if (status >= 500) logError(error);
    res.status(status).json({
      error: status >= 500 ? plannerMessages[error.code]||'The backend could not complete this operation.' : error.message,
      code: error.code || 'REQUEST_FAILED'
    });
  };
}
