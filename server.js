const app = require('./app');
const connectDB = require('./config/db');

const startServer = async () => {
  try {
    await connectDB();

    const port = process.env.PORT || 3000;

    app.listen(port, () => {
      console.log(`SkillNexa server running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Unable to start SkillNexa server:', error.message);
    process.exit(1);
  }
};

startServer();
