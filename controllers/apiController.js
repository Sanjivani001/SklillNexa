const mongoose = require('mongoose');

const connectionStateMap = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

exports.healthCheck = (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'SkillNexa API',
    timestamp: new Date().toISOString()
  });
};

exports.dbStatus = (req, res) => {
  const readyState = mongoose.connection.readyState;

  res.status(200).json({
    status: connectionStateMap[readyState] || 'unknown',
    readyState,
    database: mongoose.connection.name || null,
    host: mongoose.connection.host || null,
    timestamp: new Date().toISOString()
  });
};
