'use strict';

const GlyphStore = require('../js/lib/glyph-store');

module.exports.store = GlyphStore.create({
  brush: require('../js/data/glyphs-brush'),
  antique: require('../js/data/glyphs-antique'),
});
