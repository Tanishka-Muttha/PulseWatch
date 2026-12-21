import { useEffect, useRef, useState } from 'react';
import { Modal } from '../common/Modal';
import { getErrorMessage } from '../../utils/formatters';

const SEVERITIES = ['low', 'medium', 'high', 'critical'];

// Renders a reusable modal form for creating or editing a monitored service.
// Validates name, HTTP/HTTPS URL, severity, and owner before calling the backend API.
export function ServiceFormModal({
  isOpen,
  initialService,
  users,
  onClose,
  onSubmit
}) {
  const isEditing = Boolean(initialService);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [owner, setOwner] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

    const formInitialized = useRef(false);

  // Initializes form fields once whenever the modal opens.
  // Prevents background refresh from resetting user input.
  useEffect(function syncFormFields() {
    if (!isOpen) {
      formInitialized.current = false;
      return;
    }

    if (formInitialized.current) {
      return;
    }

    formInitialized.current = true;
    setErrorMessage('');

    if (initialService) {
      setName(initialService.name || '');
      setUrl(initialService.url || '');
      setSeverity(initialService.severity || 'medium');
      setOwner(initialService.owner?._id || initialService.owner || '');
    } else {
      setName('');
      setUrl('');
      setSeverity('medium');
      setOwner(users[0]?.id || '');
    }
  }, [isOpen, initialService, users]);
  // Validates service fields and forwards the payload to the parent submit handler.
  // Displays backend validation errors inside the modal without losing user input.
  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');

    if (name.trim().length < 2) {
      setErrorMessage('Service name must be at least 2 characters.');
      return;
    }
    if (!url.trim().startsWith('http://') && !url.trim().startsWith('https://')) {
      setErrorMessage('URL must start with http:// or https://.');
      return;
    }
    if (!owner) {
      setErrorMessage('Please select a service owner.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        url: url.trim(),
        severity,
        owner
      });
      onClose();
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to save service.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title={isEditing ? 'Edit Service' : 'Add Service'}
      onClose={onClose}
    >
      {errorMessage && <div className="alert-error">{errorMessage}</div>}

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="service-name">
            Service Name
          </label>
          <input
            id="service-name"
            type="text"
            className="input"
            placeholder="Payments API"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="service-url">
            Health Check URL
          </label>
          <input
            id="service-url"
            type="url"
            className="input mono"
            placeholder="https://api.example.com/health"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="service-severity">
            Severity
          </label>
          <select
            id="service-severity"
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

        <div className="form-group">
          <label className="form-label" htmlFor="service-owner">
            Service Owner
          </label>
          <select
            id="service-owner"
            className="select"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            required
          >
            <option value="">Select owner...</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Service'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
