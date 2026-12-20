const express = require('express');
const serviceController = require('../controllers/serviceController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { validateBody, validateQuery } = require('../middleware/validateMiddleware');
const {
  createServiceSchema,
  updateServiceSchema,
  serviceChecksQuerySchema
} = require('../validators/serviceValidator');

const strictBodyOptions = { allowUnknown: false, stripUnknown: false };

const router = express.Router();

router.use(protect);

router.get('/', serviceController.listServices);
router.get('/:id/checks', validateQuery(serviceChecksQuerySchema), serviceController.getServiceChecks);
router.get('/:id', serviceController.getServiceById);

router.post('/', requireAdmin, validateBody(createServiceSchema, strictBodyOptions), serviceController.createService);
router.patch('/:id', requireAdmin, validateBody(updateServiceSchema, strictBodyOptions), serviceController.updateService);
router.delete('/:id', requireAdmin, serviceController.deleteService);
router.patch('/:id/toggle', requireAdmin, serviceController.toggleService);

module.exports = router;