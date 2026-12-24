const mongoose = require('mongoose');

// A franchise person inside a state card: name, location, services/business and mobile number(s).
const personSchema = new mongoose.Schema({
  name:     { type: String, required: true, trim: true },
  location: { type: String, trim: true, default: '' },
  services: { type: String, trim: true, default: '' },
  phones: {
    type: [String],
    validate: {
      validator: (v) => Array.isArray(v) && v.length > 0,
      message: 'Add at least one mobile number for every person',
    },
  },
  business: String, category: String, state: String, district: String, city: String,
  address: String, whatsapp: String, email: String, image: String,
  verified: Boolean, active: Boolean, order: Number,
  migrationId: String, archivedAt: Date, createdAt: Date, updatedAt: Date,
  phone:  String, // legacy single-number field (old records only)
}, { _id: false });

const franchisePartnerSchema = new mongoose.Schema({
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Associate' },
  publicationMode: { type: String, enum: ['instant'] },
  reviewStatus: { type: String, enum: ['draft', 'pending', 'approved', 'rejected'] },
  // Only newly written cards have keys. Untouched legacy records stay outside this index.
  identityKeys: { type: [String], default: undefined },
  archivedAt: Date,
  state:   { type: String, default: '', trim: true },
  order:   { type: Number, default: 0 },
  // Array order IS display order: index 0 (top) = newest person.
  persons: [personSchema],
}, { timestamps: true });

franchisePartnerSchema.index({ identityKeys: 1 }, { unique: true, sparse: true });
franchisePartnerSchema.index({ 'persons.migrationId': 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('FranchisePartner', franchisePartnerSchema);
