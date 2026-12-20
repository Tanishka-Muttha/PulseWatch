import { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { useAuth } from '../../hooks/useAuth';
import { getErrorMessage } from '../../utils/formatters';

const SEVERITIES = ['low', 'medium', 'high', 'critical'];

// Renders a modal form to create a manual incident against a monitored service.
// Only allows admins to pick an explicit assignee; engineers default to the service owner.
export function CreateIncidentModal({ isOpen, services, users, onClose, onSubmit }) {
  const { isAdmin } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [severity, setSeverity] = useState('high');
  const [assignedTo, setAssignedTo] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(function resetForm() {
    if (!isOpen) {
      return;
    }
    setTitle('');
    setDescription('');
    setServiceId(services[0]?._id || '');
    setSeverity('high');
    setAssignedTo('');
    setErrorMessage('');
  }, [isOpen, services]);

  // Validates manual incident inputs and sends the payload to POST /api/incidents.
  // Omits assignedTo for non-admins so the backend defaults assignment to the service owner.
  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');

    if (title.trim().length < 3) {
      setErrorMessage('Incident title must be at least 3 characters.');
      return;
    }
    if (!serviceId) {
      setErrorMessage('Please select a service.');
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      service: serviceId,
      severity
    };

    if (isAdmin && assignedTo) {
      payload.assignedTo = assignedTo;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create incident.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} title="Create Manual Incident" onClose={onClose}>
      {errorMessage && <div className="alert-error">{errorMessage}</div>}

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="inc-title">
            Title
          </label>
          <input
            id="inc-title"
            type="text"
            className="input"
            placeholder="Elevated 502 responses on checkout"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="inc-desc">
            Description
          </label>
          <textarea
            id="inc-desc"
            className="textarea"
            rows={3}
            placeholder="Impact summary or initial observations..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="inc-service">
            Service
          </label>
          <select
            id="inc-service"
            className="select"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            required
          >
            <option value="">Select service...</option>
            {services.map((svc) => (
              <option key={svc._id} value={svc._id}>
                {svc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="inc-severity">
            Severity
          </label>
          <select
            id="inc-severity"
            className="select"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            {SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                {sev.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <div className="form-group">
            <label className="form-label" htmlFor="inc-assignee">
              Assign To (optional, defaults to service owner)
            </label>
            <select
              id="inc-assignee"
              className="select"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
            >
              <option value="">Default (Service Owner)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Creating...' : 'Create Incident'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
