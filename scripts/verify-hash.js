const b = require('bcryptjs');
const hash = '$2a$10$P0bYMgrGGj7RigsXvLI5VORYCiXYV9gPw3IsNNaQ9poCPow1o2k5O';
b.compare('12345678', hash).then(r => console.log('match:', r));
