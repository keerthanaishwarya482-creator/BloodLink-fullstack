
const express = require('express');
const router = express.Router();

router.use('/health', require('./health'));
router.use('/docs', require('./docs'));

router.use('/blood', require('./blood'));
router.use('/validate', require('./validate'));

router.use('/auth', require('./auth'));
router.use('/users', require('./users'));
router.use('/donors', require('./donors'));
router.use('/requests', require('./requests'));
router.use('/appointments', require('./appointments'));
router.use('/notifications', require('./notifications'));
router.use('/certificates', require('./certificates'));
router.use('/admin', require('./admin'));
router.use('/communities', require('./communities'));

router.use('/', require('./future').router);

module.exports = router;
