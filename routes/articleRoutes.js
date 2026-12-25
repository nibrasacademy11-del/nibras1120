// The website's articles, for everyone (controllers/articleController.js)
const express = require('express');
const router = express.Router();
const articles = require('../controllers/articleController');

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/', handle(articles.list));
router.get('/:slug', handle(articles.get));

module.exports = router;
