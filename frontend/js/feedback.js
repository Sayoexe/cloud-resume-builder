(() => {
  const form = document.getElementById('feedback-form');
  if (!form) return;

  const status = document.getElementById('feedback-status');
  const nameField = document.getElementById('feedback-name');
  const emailField = document.getElementById('feedback-email');
  const categoryField = document.getElementById('feedback-category');
  const ratingGroup = document.getElementById('feedback-rating');
  const ratingInputs = [...form.querySelectorAll('input[name="rating"]')];
  const starLabels = [...form.querySelectorAll('.feedback-star')];
  const messageField = document.getElementById('feedback-message');
  const submitButton = form.querySelector('[type="submit"]');
  const submitLabel = submitButton.querySelector('[data-submit-label]');
  const defaultSubmitLabel = submitLabel.textContent;
  const categories = new Set([
    'Bug Report',
    'Feature Request',
    'UI/UX Suggestion',
    'General Feedback'
  ]);

  let currentUser;
  try {
    currentUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
  } catch {
    currentUser = null;
  }

  if (
    !currentUser
    || typeof currentUser.email !== 'string'
    || !currentUser.email.trim()
    || typeof currentUser.sessionToken !== 'string'
    || !currentUser.sessionToken.trim()
  ) {
    window.location.replace('login.html');
    return;
  }

  nameField.value = typeof currentUser.name === 'string' ? currentUser.name : '';
  emailField.value = currentUser.email;

  let isSubmitting = false;

  function showStatus(text, type) {
    status.className = `feedback-status ${type}`;
    status.textContent = text;
  }

  function clearValidationState() {
    status.className = 'feedback-status';
    status.textContent = '';
    nameField.removeAttribute('aria-invalid');
    emailField.removeAttribute('aria-invalid');
    categoryField.removeAttribute('aria-invalid');
    ratingGroup.removeAttribute('aria-invalid');
    messageField.removeAttribute('aria-invalid');
  }

  function showFieldError(field, text) {
    field.setAttribute('aria-invalid', 'true');
    showStatus(text, 'error');
    field.focus();
  }

  function updateSelectedStars(rating) {
    starLabels.forEach((star, index) => {
      star.classList.toggle('is-selected', index < rating);
    });
  }

  ratingGroup.addEventListener('change', (event) => {
    const ratingInput = event.target.closest('input[name="rating"]');
    if (!ratingInput) return;
    ratingGroup.removeAttribute('aria-invalid');
    updateSelectedStars(Number(ratingInput.value));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting || submitButton.disabled) return;
    clearValidationState();

    const name = nameField.value.trim();
    if (!name || Array.from(name).length > 80) {
      showFieldError(nameField, 'Enter a name of 1 to 80 characters.');
      return;
    }

    const email = emailField.value.trim();
    emailField.value = email;
    const emailDomain = email.slice(email.lastIndexOf('@') + 1);
    if (
      !email
      || email.length > 254
      || !emailField.checkValidity()
      || !emailDomain.includes('.')
    ) {
      showFieldError(emailField, 'Enter a valid contact email address.');
      return;
    }

    const category = categoryField.value;
    if (!categories.has(category)) {
      showFieldError(categoryField, 'Choose a feedback category before submitting.');
      return;
    }

    const selectedRating = ratingInputs.find((input) => input.checked);
    if (!selectedRating) {
      ratingGroup.setAttribute('aria-invalid', 'true');
      showStatus('Choose a rating from 1 to 5 stars.', 'error');
      ratingInputs[0].focus();
      return;
    }

    const message = messageField.value.trim();
    if (!message || Array.from(message).length > 2000) {
      showFieldError(messageField, 'Enter a feedback message of 1 to 2,000 characters.');
      return;
    }

    isSubmitting = true;
    submitButton.disabled = true;
    submitLabel.textContent = 'Submitting...';
    form.setAttribute('aria-busy', 'true');
    showStatus('Submitting your feedback...', 'pending');

    try {
      await apiRequest('/resumes/feedback', 'POST', {
        feedbackType: 'platform',
        name,
        email,
        category,
        rating: Number(selectedRating.value),
        message
      });

      form.reset();
      nameField.value = name;
      emailField.value = email;
      updateSelectedStars(0);
      showStatus('Thank you! Your feedback has been saved.', 'success');
    } catch (error) {
      showStatus(
        error instanceof Error && Number.isInteger(error.status)
          ? error.message
          : 'We could not reach the feedback service. Please try again.',
        'error'
      );
    } finally {
      isSubmitting = false;
      submitButton.disabled = false;
      submitLabel.textContent = defaultSubmitLabel;
      form.removeAttribute('aria-busy');
    }
  });
})();
