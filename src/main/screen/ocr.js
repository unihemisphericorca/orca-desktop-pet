// Reads the words in a picture using the Vision framework that is already part of macOS.
// Nothing is installed and nothing leaves the Mac.
const { execFile } = require('child_process');

const SCRIPT = `
ObjC.import('Vision'); ObjC.import('Foundation');
function run(argv) {
  const req = $.VNRecognizeTextRequest.alloc.init;
  req.recognitionLevel = 0;               // accurate
  req.usesLanguageCorrection = true;
  const h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(argv[0]), $.NSDictionary.dictionary);
  h.performRequestsError($.NSArray.arrayWithObject(req), Ref());
  const rs = req.results, out = [];
  for (let i = 0; i < rs.count; i++) { const c = rs.objectAtIndex(i).topCandidates(1); if (c.count) out.push(ObjC.unwrap(c.objectAtIndex(0).string)); }
  return out.join('\\n');
}`;

function readText(pngPath) {
  return new Promise((resolve, reject) => {
    execFile('osascript', ['-l', 'JavaScript', '-e', SCRIPT, pngPath], { timeout: 40000, maxBuffer: 8e6 }, (err, out) => {
      if (err) reject(err); else resolve(String(out).trim());
    });
  });
}

module.exports = { readText };
