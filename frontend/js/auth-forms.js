(() => {
  const NAME_PATTERN = /^[A-Za-z]+(?: +[A-Za-z]+)*$/;
  const PHONE_PATTERN = /^[+\d][\d\s()-]{6,19}$/;
  const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18"></path><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.8 15.8 0 0 1-3.1 3.8"></path><path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 4.1-.8"></path></svg>';

  function showError(field, message, text) {
    field.setAttribute('aria-invalid', 'true');
    message.classList.add('error');
    message.textContent = text;
    field.focus();
  }

  function initializeForm(form) {
    const isRegistration = form.dataset.authForm === 'register';
    const nameField = form.querySelector('[name="name"]');
    const contactField = form.querySelector('[name="contactNumber"]');
    const emailField = form.querySelector('[name="email"]');
    const passwordField = form.querySelector('[name="password"]');
    const passwordToggle = form.querySelector('[data-password-toggle]');
    const submitButton = form.querySelector('[type="submit"]');
    const message = form.querySelector('.auth-message');
    const fields = [nameField, contactField, emailField, passwordField].filter(Boolean);

    function setPasswordVisibility(isVisible) {
      passwordField.type = isVisible ? 'text' : 'password';
      passwordToggle.setAttribute('aria-pressed', String(isVisible));
      passwordToggle.setAttribute('aria-label', isVisible ? 'Hide password' : 'Show password');
      passwordToggle.innerHTML = isVisible ? EYE_OFF_ICON : EYE_ICON;
    }

    passwordToggle.addEventListener('click', () => {
      setPasswordVisibility(passwordField.type === 'password');
    });
    setPasswordVisibility(false);

    if (!isRegistration) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('registered') === '1') {
        message.classList.add('success');
        message.textContent = 'Account created! Please log in.';
        const prefillEmail = params.get('email');
        if (prefillEmail && emailField) {
          emailField.value = prefillEmail;
          passwordField.focus();
        }
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submitButton.disabled) return;

      message.className = 'auth-message';
      message.textContent = '';
      fields.forEach((field) => field.removeAttribute('aria-invalid'));

      const name = nameField ? nameField.value.trim() : '';
      const contactNumber = contactField ? contactField.value.trim() : '';
      const accountTypeField = form.querySelector('input[name="accountType"]:checked');
      const accountType = accountTypeField ? accountTypeField.value : '';
      const email = emailField.value.trim();
      const password = passwordField.value;

      if (isRegistration && !NAME_PATTERN.test(name)) {
        showError(
          nameField,
          message,
          'Enter your full name using English letters and spaces only.'
        );
        return;
      }

      if (isRegistration && contactNumber && !PHONE_PATTERN.test(contactNumber)) {
        showError(
          contactField,
          message,
          'Enter a valid contact number, or leave it blank.'
        );
        return;
      }

      emailField.value = email;
      const emailDomain = email.slice(email.lastIndexOf('@') + 1);
      if (!emailField.checkValidity() || !emailDomain.includes('.')) {
        showError(emailField, message, 'Enter a valid email address, such as you@example.com.');
        return;
      }

      if (!password) {
        showError(passwordField, message, 'Enter your password to continue.');
        return;
      }

      if (isRegistration && Array.from(password).length < 8) {
        showError(passwordField, message, 'Password must contain at least 8 characters.');
        return;
      }

      submitButton.disabled = true;
      try {
        const normalizedEmail = email.toLowerCase();
        const profileCacheKey = `cloudfolio_profile_${normalizedEmail}`;
        if (isRegistration) {
          await apiRequest('/register', 'POST', {
            name,
            email,
            password,
            accountType,
            contactNumber
          });
          localStorage.setItem(profileCacheKey, JSON.stringify({
            name,
            email: normalizedEmail,
            accountType,
            contactNumber
          }));
          const registerPanel = document.getElementById('register-panel');
          const loginPanel = document.getElementById('login-panel');
          if (registerPanel && loginPanel) {
            form.reset();
            registerPanel.hidden = true;
            loginPanel.hidden = false;
            const loginEmailField = document.getElementById('login-email');
            const loginPasswordField = document.getElementById('login-password');
            const loginMessage = document.getElementById('login-message');
            if (loginEmailField) loginEmailField.value = email;
            if (loginMessage) {
              loginMessage.className = 'auth-message success';
              loginMessage.textContent = 'Account created! Please log in.';
            }
            if (loginPasswordField) loginPasswordField.focus();
            return;
          }
          window.location.href = `login.html?registered=1&email=${encodeURIComponent(email)}`;
          return;
        }

        const user = await apiRequest('/login', 'POST', { email, password });
        let cachedProfile = {};
        try {
          cachedProfile = JSON.parse(localStorage.getItem(profileCacheKey) || '{}') || {};
        } catch (_) {
          cachedProfile = {};
        }
        const resolvedAccountType = user.accountType || cachedProfile.accountType || '';
        const resolvedContactNumber = user.contactNumber || cachedProfile.contactNumber || '';
        localStorage.setItem(profileCacheKey, JSON.stringify({
          name: user.name,
          email: user.email,
          accountType: resolvedAccountType,
          contactNumber: resolvedContactNumber
        }));
        localStorage.setItem('currentUser', JSON.stringify({
          name: user.name,
          email: user.email,
          accountType: resolvedAccountType,
          contactNumber: resolvedContactNumber,
          sessionToken: user.sessionToken
        }));
        window.location.replace('dashboard.html');
      } catch (error) {
        message.classList.add('error');
        message.textContent = error instanceof Error ? error.message : String(error);
      } finally {
        submitButton.disabled = false;
      }
    });
  }

  document.querySelectorAll('form[data-auth-form]').forEach(initializeForm);

  const registerPanel = document.getElementById('register-panel');
  const loginPanel = document.getElementById('login-panel');
  if (registerPanel && loginPanel) {
    document.querySelectorAll('[data-auth-switch]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const target = link.getAttribute('data-auth-switch');
        const showLogin = target === 'login';
        registerPanel.hidden = showLogin;
        loginPanel.hidden = !showLogin;
        const focusTarget = showLogin
          ? document.getElementById('login-email')
          : document.getElementById('register-name');
        if (focusTarget) focusTarget.focus();
      });
    });
  }
})();
