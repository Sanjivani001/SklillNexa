const mongoose = require('mongoose');

const skillSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  category: {
    type: String,
    required: true,
    enum: ['technical', 'soft']
  },
  proficiencyLevel: {
    type: String,
    required: true,
    enum: ['beginner', 'intermediate', 'advanced', 'expert', 'not_assessed']
  },
  source: {
    type: String,
    enum: ['manual', 'resume_approved', 'assessment'],
    default: 'manual'
  },
  yearsOfExperience: {
    type: Number,
    min: 0,
    max: 80
  }
});

const certificationSchema = new mongoose.Schema({
  certificateName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  issuingOrganization: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  issueDate: Date,
  credentialUrl: {
    type: String,
    trim: true,
    maxlength: 500
  }
});

const projectSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  technologies: [{
    type: String,
    trim: true,
    maxlength: 60
  }],
  projectUrl: {
    type: String,
    trim: true,
    maxlength: 500
  },
  completionDate: Date,
  projectStatus: {
    type: String,
    required: true,
    enum: ['ongoing', 'completed', 'paused']
  }
});

const studentProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ''
    },
    location: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    dateOfBirth: Date,
    professionalBio: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    profilePicture: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    institution: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    degree: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    fieldOfStudy: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    graduationYear: {
      type: Number,
      min: 1900,
      max: new Date().getFullYear() + 20
    },
    currentAcademicYear: {
      type: String,
      trim: true,
      maxlength: 60,
      default: ''
    },
    gpaOrPercentage: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ''
    },
    academicStatus: {
      type: String,
      enum: ['', 'studying', 'graduated', 'seeking', 'other'],
      default: ''
    },
    skills: {
      type: [skillSchema],
      default: []
    },
    preferredCareerDomains: {
      type: [String],
      default: []
    },
    preferredJobRoles: {
      type: [String],
      default: []
    },
    preferredWorkMode: {
      type: String,
      enum: ['', 'remote', 'hybrid', 'onsite', 'flexible'],
      default: ''
    },
    careerGoals: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    certifications: {
      type: [certificationSchema],
      default: []
    },
    projects: {
      type: [projectSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('StudentProfile', studentProfileSchema);
