const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    throw new Error('MONGODB_URI is missing. Add it to your .env file before starting the app.');
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(mongoURI);
    console.log('MongoDB connected successfully.');
  } catch (error) {
    console.error('MongoDB connection failed. Check the configured URI and network access.');

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production database connection failed. Check your MongoDB Atlas credentials and connection string.');
    }

    throw new Error('MongoDB connection failed. Check the connection configuration.');
  }
};

module.exports = connectDB;
