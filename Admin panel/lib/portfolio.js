const db = require('../database');

// Turn any Drive share/view link into preview + download URLs.
function driveId(url) {
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/.exec(url || '') ||
            /docs\.google\.com\/(?:document|presentation)\/d\/([\w-]{10,})/.exec(url || '');
  return m ? m[1] : null;
}
function describeCv(raw) {
  const url = (raw || '').trim();
  if (!url) return { source: 'bundled', status: 'Using bundled cv.pdf', file: '/cv.pdf', preview: '/cv.pdf', download: '/cv.pdf', original: '' };
  const id = driveId(url);
  if (id) return { source: 'drive', status: 'Google Drive file', file: `/api/cv/file`, preview: `https://drive.google.com/file/d/${id}/preview`,
                   download: `https://drive.google.com/uc?export=download&id=${id}`, original: url, id };
  if (url.startsWith('/') || /^https?:\/\//i.test(url)) return { source: 'pdf', status: 'Direct PDF link', file: url, preview: url, download: url, original: url };
  return { source: 'bundled', status: 'Invalid link - using bundled cv.pdf', file: '/cv.pdf', preview: '/cv.pdf', download: '/cv.pdf', original: url };
}
function buildPortfolio() {
  const profile = db.prepare('SELECT * FROM profile WHERE id = 1').get() || {};
  profile.cv = describeCv(profile.cv_url);
  return {
    profile,
    buttons: db.prepare('SELECT id,label,url,icon,is_external,position FROM nav_buttons WHERE is_active = 1 ORDER BY sort_order, id').all(),
    skills: db.prepare('SELECT * FROM skills ORDER BY proficiency DESC').all(),
    experiences: db.prepare('SELECT * FROM experiences ORDER BY id DESC').all(),
    education: db.prepare('SELECT * FROM education ORDER BY id ASC').all(),
    projects: db.prepare('SELECT * FROM projects ORDER BY id DESC').all(),
    certificates: db.prepare('SELECT * FROM certificates ORDER BY id DESC').all()
  };
}
module.exports = { buildPortfolio, describeCv, driveId };
