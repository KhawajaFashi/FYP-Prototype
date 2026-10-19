const fs = require('node:fs');
const filename = '/tmp/crucible-scan.json';
fetch('http://127.0.0.1:1881/api/getTagValue?ids=' + encodeURIComponent('["scan"]'))
  .then(async response => {
    const [tag] = await response.json();
    if (!response.ok || !Number.isFinite(tag?.value)) process.exit(1);
    let previous;
    try {previous = JSON.parse(fs.readFileSync(filename, 'utf8'));} catch {}
    if (!previous || previous.value !== tag.value) {
      fs.writeFileSync(filename, JSON.stringify({value:tag.value,changedAt:Date.now()}));
      process.exit(0);
    }
    process.exit(Date.now() - previous.changedAt < 8000 ? 0 : 1);
  }).catch(() => process.exit(1));
