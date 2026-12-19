const express = require('express');
const incidentController = require('../controllers/incidentController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { validateBody, validateQuery } = require('../middleware/validateMiddleware');
const {
  createIncidentSchema,
  updateStatusSchema,
  assignIncidentSchema,
  addCommentSchema,
  listIncidentsQuerySchema
} = require('../validators/incidentValidator');

const strictBodyOptions = { allowUnknown: false, stripUnknown: false };

const router = express.Router();

router.use(protect);

router.post(
  '/',
  validateBody(createIncidentSchema, strictBodyOptions),
  incidentController.createIncident
);
router.get('/', validateQuery(listIncidentsQuerySchema), incidentController.listIncidents);
router.get('/:id', incidentController.getIncidentById);
router.patch(
  '/:id/status',
  validateBody(updateStatusSchema, strictBodyOptions),
  incidentController.updateIncidentStatus
);
router.patch(
  '/:id/assign',
  requireAdmin,
  validateBody(assignIncidentSchema, strictBodyOptions),
  incidentController.assignIncident
);
router.post(
  '/:id/comments',
  validateBody(addCommentSchema, strictBodyOptions),
  incidentController.addIncidentComment
);

module.exports = router;
