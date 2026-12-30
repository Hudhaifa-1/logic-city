// loads the plain page scripts into Node, for the tests and the road builder
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = (...names) => {
  for (const n of names) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', n), 'utf8'), { filename: n });
  return globalThis.TC;
};
