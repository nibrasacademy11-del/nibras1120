// The website and its services on the pretend iPhone's Mac, with the made-up data of tools/seed-demo.js
Object.assign(process.env, {
    MONGO_URI: 'mongodb://127.0.0.1:27031/nibras_demo?replicaSet=rs0', MONGO_URI_FALLBACK: '',
    JWT_SECRET: 'demo-only-secret-0123456789abcdef0123456789', EMAIL_USER: '', EMAIL_PASS: '',
    ADMIN_EMAIL: '', ADMIN_PASSWORD: '', NODE_ENV: 'development', SITE_URL: 'http://localhost:3301'
});
require('../../server.js').listen(3301, () => console.log('The practice academy is on 3301'));
