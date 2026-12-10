(() => {
  const PHONE_PATTERN = /^[+\d][\d\s()-]{6,19}$/;
  const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18"></path><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7s-1.1 2.2-3.1 3.8"></path><path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 4.1-.8"></path></svg>';

  const profileForm = document.getElementById("account-profile-form");
  const passwordForm = document.getElementById("account-password-form");
  const updatePasswordDialog = document.getElementById("update-password-dialog");
  const openUpdatePasswordButton = document.getElementById("open-update-password");
  const cancelUpdatePasswordButton = document.getElementById("cancel-update-password");
  const deleteForm = document.getElementById("delete-account-form");
  const deleteDialog = document.getElementById("delete-account-dialog");
  const profileStatus = document.getElementById("account-profile-status");
  const passwordStatus = document.getElementById("account-password-status");
  const passwordSummaryStatus = document.getElementById("account-password-summary-status");
  const deleteStatus = document.getElementById("delete-account-status");

  const editToggleButtons = document.querySelectorAll("[data-edit-field]");
  const saveProfileButton = document.getElementById("save-profile-button");
  const accountTypeField = document.getElementById("account-type");
  const accountNameField = document.getElementById("account-name");
  const accountContactField = document.getElementById("account-contact");
  const accountEmailField = document.getElementById("account-email");
  const currentPasswordField = document.getElementById("current-password");
  const newPasswordField = document.getElementById("new-password");
  const confirmPasswordField = document.getElementById("confirm-password");
  const changePasswordButton = document.getElementById("change-password-button");
  const openDeleteButton = document.getElementById("open-delete-account");
  const cancelDeleteButton = document.getElementById("cancel-delete-account");
  const confirmDeleteButton = document.getElementById("confirm-delete-account");

  function setStatus(element, message, type = "") {
    if (!element) return;
    element.className = `account-status${type ? ` ${type}` : ""}`;
    element.textContent = message;
  }

  function readJsonStorage(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      return parsed ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function setPasswordVisibility(button, visible) {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute(
      "aria-label",
      `${visible ? "Hide" : "Show"} ${input.labels[0].textContent.toLowerCase()}`
    );
    button.innerHTML = visible ? EYE_OFF_ICON : EYE_ICON;
  }

  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    setPasswordVisibility(button, false);
    button.addEventListener("click", () => {
      setPasswordVisibility(button, button.getAttribute("aria-pressed") !== "true");
    });
  });

  function setFieldEditable(field, editable) {
    if (!field) return;
    if (field.tagName === "SELECT") {
      field.disabled = !editable;
    } else {
      field.readOnly = !editable;
    }
    const button = document.querySelector(`[data-edit-field="${field.id}"]`);
    if (button) {
      button.classList.toggle("is-editing", editable);
      button.setAttribute("aria-pressed", String(editable));
    }
  }

  function hasAnyEditableField() {
    return (
      !accountTypeField.disabled
      || !accountContactField.readOnly
      || !accountEmailField.readOnly
    );
  }

  function lockProfileFields() {
    setFieldEditable(accountTypeField, false);
    setFieldEditable(accountContactField, false);
    setFieldEditable(accountEmailField, false);
    saveProfileButton.disabled = true;
  }

  function syncPasswordFieldLock() {
    if (profileForm.dataset.deletionPending === "true") {
      newPasswordField.disabled = true;
      confirmPasswordField.disabled = true;
      changePasswordButton.disabled = true;
      return;
    }
    const hasCurrentPassword = currentPasswordField.value.length > 0;
    newPasswordField.disabled = !hasCurrentPassword;
    confirmPasswordField.disabled = !hasCurrentPassword;
    changePasswordButton.disabled = !hasCurrentPassword;
  }

  editToggleButtons.forEach((button) => {
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      if (profileForm.dataset.deletionPending === "true") return;
      const target = document.getElementById(button.getAttribute("data-edit-field"));
      if (!target) return;
      const currentlyEditable = target.tagName === "SELECT" ? !target.disabled : !target.readOnly;
      setFieldEditable(target, !currentlyEditable);
      saveProfileButton.disabled = !hasAnyEditableField();
      if (!currentlyEditable) {
        target.focus();
      }
    });
  });

  currentPasswordField.addEventListener("input", syncPasswordFieldLock);
  syncPasswordFieldLock();

  function populateProfileFromLocal() {
    const currentUser = readJsonStorage("currentUser", {}) || {};
    const email = (currentUser.email || "").toLowerCase();
    const cachedProfile = email ? (readJsonStorage(`cloudfolio_profile_${email}`, {}) || {}) : {};

    accountNameField.value = currentUser.name || cachedProfile.name || "";
    accountEmailField.value = currentUser.email || cachedProfile.email || "";
    accountTypeField.value = currentUser.accountType || cachedProfile.accountType || "";
    accountContactField.value = currentUser.contactNumber || cachedProfile.contactNumber || "";
  }

  async function loadProfile() {
    lockProfileFields();
    populateProfileFromLocal();

    try {
      const result = await apiRequest("/account/profile");
      const profile = result.profile || {};
      const currentUser = readJsonStorage("currentUser", {}) || {};
      const email = (profile.email || currentUser.email || "").toLowerCase();
      const cachedProfile = email ? (readJsonStorage(`cloudfolio_profile_${email}`, {}) || {}) : {};

      accountNameField.value = profile.name || currentUser.name || cachedProfile.name || "";
      accountEmailField.value = profile.email || currentUser.email || cachedProfile.email || "";
      accountTypeField.value = profile.accountType || currentUser.accountType || cachedProfile.accountType || "";
      accountContactField.value = profile.contactNumber || currentUser.contactNumber || cachedProfile.contactNumber || "";

      if (result.deletionPending) {
        profileForm.dataset.deletionPending = "true";
        [...profileForm.elements, ...passwordForm.elements].forEach((field) => {
          field.disabled = true;
        });
        editToggleButtons.forEach((button) => {
          button.disabled = true;
        });
        openUpdatePasswordButton.disabled = true;
        openDeleteButton.textContent = "Retry account deletion";
        setStatus(
          profileStatus,
          "Account deletion is still in progress. Retry below to finish removing your account.",
          "error"
        );
      }
    } catch (error) {
      if (error && error.status === 401) {
        localStorage.removeItem("currentUser");
        window.location.replace("login.html");
        return;
      }
      if (error && error.status !== 404) {
        setStatus(profileStatus, error.message || "Could not load your account details.", "error");
      }
    }
  }

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (profileForm.dataset.submitting === "true") return;

    const name = accountNameField.value.trim();
    const email = accountEmailField.value.trim().toLowerCase();
    const accountType = accountTypeField.value;
    const contactNumber = accountContactField.value.trim();

    const emailDomain = email.slice(email.lastIndexOf("@") + 1);
    accountEmailField.value = email;
    if (!email || !accountEmailField.checkValidity() || !emailDomain.includes(".")) {
      setFieldEditable(accountEmailField, true);
      setStatus(profileStatus, "Enter a valid email address, such as you@example.com.", "error");
      accountEmailField.focus();
      return;
    }

    if (accountType && !["student", "working_professional"].includes(accountType)) {
      setFieldEditable(accountTypeField, true);
      setStatus(profileStatus, "Choose a valid role.", "error");
      accountTypeField.focus();
      return;
    }

    if (contactNumber && !PHONE_PATTERN.test(contactNumber)) {
      setFieldEditable(accountContactField, true);
      setStatus(profileStatus, "Enter a valid phone number, or leave it blank.", "error");
      accountContactField.focus();
      return;
    }

    profileForm.dataset.submitting = "true";
    saveProfileButton.disabled = true;
    setStatus(profileStatus, "");

    const previousUser = readJsonStorage("currentUser", null);
    const previousEmail = ((previousUser && previousUser.email) || "").toLowerCase();

    try {
      const payload = {
        name,
        accountType,
        contactNumber
      };
      if (previousEmail && email !== previousEmail) {
        payload.newEmail = email;
      }

      let savedName = name;
      let savedEmail = email;
      let savedAccountType = accountType;
      let savedContactNumber = contactNumber;
      let newSessionToken = null;

      try {
        const result = await apiRequest("/account/profile", "PUT", payload);
        const updatedProfile = result.profile || {};
        savedName = updatedProfile.name || name;
        savedEmail = (updatedProfile.email || email).toLowerCase();
        savedAccountType = updatedProfile.accountType !== undefined ? updatedProfile.accountType : accountType;
        savedContactNumber = updatedProfile.contactNumber !== undefined ? updatedProfile.contactNumber : contactNumber;
        if (typeof result.sessionToken === "string") {
          newSessionToken = result.sessionToken;
        }
      } catch (apiError) {
        if (!apiError || apiError.status !== 404) {
          throw apiError;
        }
      }

      accountNameField.value = savedName;
      accountEmailField.value = savedEmail;
      accountTypeField.value = savedAccountType;
      accountContactField.value = savedContactNumber;

      if (previousEmail && previousEmail !== savedEmail) {
        localStorage.removeItem(`cloudfolio_profile_${previousEmail}`);
      }
      if (savedEmail) {
        localStorage.setItem(`cloudfolio_profile_${savedEmail}`, JSON.stringify({
          name: savedName,
          email: savedEmail,
          accountType: savedAccountType,
          contactNumber: savedContactNumber
        }));
      }
      if (previousUser) {
        previousUser.name = savedName;
        previousUser.email = savedEmail;
        previousUser.accountType = savedAccountType;
        previousUser.contactNumber = savedContactNumber;
        if (newSessionToken) {
          previousUser.sessionToken = newSessionToken;
        }
        localStorage.setItem("currentUser", JSON.stringify(previousUser));
      }

      lockProfileFields();
      setStatus(profileStatus, "Your profile has been updated.", "success");
    } catch (error) {
      setStatus(profileStatus, error.message || "Could not update your profile.", "error");
      saveProfileButton.disabled = !hasAnyEditableField();
    } finally {
      profileForm.dataset.submitting = "false";
    }
  });

  function resetPasswordModal() {
    passwordForm.reset();
    passwordForm.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
      setPasswordVisibility(toggle, false);
    });
    setStatus(passwordStatus, "");
    syncPasswordFieldLock();
  }

  openUpdatePasswordButton.addEventListener("click", () => {
    if (profileForm.dataset.deletionPending === "true") return;
    resetPasswordModal();
    setStatus(passwordSummaryStatus, "");
    updatePasswordDialog.showModal();
    currentPasswordField.focus();
  });

  cancelUpdatePasswordButton.addEventListener("click", () => {
    if (passwordForm.dataset.submitting !== "true") {
      updatePasswordDialog.close();
    }
  });

  updatePasswordDialog.addEventListener("click", (event) => {
    if (event.target === updatePasswordDialog && passwordForm.dataset.submitting !== "true") {
      updatePasswordDialog.close();
    }
  });

  updatePasswordDialog.addEventListener("close", () => {
    if (passwordForm.dataset.submitting !== "true") {
      resetPasswordModal();
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (passwordForm.dataset.submitting === "true") return;

    if (!currentPasswordField.value || !newPasswordField.value || !confirmPasswordField.value) {
      setStatus(passwordStatus, "Complete all password fields.", "error");
      return;
    }
    if (Array.from(newPasswordField.value).length < 8) {
      setStatus(passwordStatus, "Your new password must contain at least 8 characters.", "error");
      newPasswordField.focus();
      return;
    }
    if (newPasswordField.value !== confirmPasswordField.value) {
      setStatus(passwordStatus, "The new password and confirmation do not match.", "error");
      confirmPasswordField.focus();
      return;
    }

    passwordForm.dataset.submitting = "true";
    changePasswordButton.disabled = true;
    cancelUpdatePasswordButton.disabled = true;
    setStatus(passwordStatus, "");
    try {
      const result = await apiRequest("/account/password", "PUT", {
        currentPassword: currentPasswordField.value,
        newPassword: newPasswordField.value,
        confirmPassword: confirmPasswordField.value
      });
      const currentUser = readJsonStorage("currentUser", null);
      if (currentUser && typeof result.sessionToken === "string") {
        currentUser.sessionToken = result.sessionToken;
        localStorage.setItem("currentUser", JSON.stringify(currentUser));
      }
      resetPasswordModal();
      updatePasswordDialog.close();
      setStatus(passwordSummaryStatus, "Your password has been updated.", "success");
    } catch (error) {
      setStatus(passwordStatus, error.message || "Could not update your password.", "error");
      syncPasswordFieldLock();
    } finally {
      passwordForm.dataset.submitting = "false";
      cancelUpdatePasswordButton.disabled = false;
    }
  });

  openDeleteButton.addEventListener("click", () => {
    deleteForm.reset();
    deleteForm.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
      setPasswordVisibility(toggle, false);
    });
    setStatus(deleteStatus, "");
    deleteDialog.showModal();
    document.getElementById("delete-account-password").focus();
  });

  cancelDeleteButton.addEventListener("click", () => deleteDialog.close());
  deleteDialog.addEventListener("click", (event) => {
    if (event.target === deleteDialog) deleteDialog.close();
  });
  deleteDialog.addEventListener("close", () => {
    if (deleteForm.dataset.submitting !== "true") {
      deleteForm.reset();
      deleteForm.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
        setPasswordVisibility(toggle, false);
      });
      setStatus(deleteStatus, "");
    }
  });

  deleteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (deleteForm.dataset.submitting === "true") return;
    const currentPassword = document.getElementById("delete-account-password").value;
    const confirmation = document.getElementById("delete-account-confirmation").value;
    if (!currentPassword) {
      setStatus(deleteStatus, "Enter your current password to continue.", "error");
      document.getElementById("delete-account-password").focus();
      return;
    }
    if (confirmation !== "DELETE") {
      setStatus(deleteStatus, "Type DELETE exactly to confirm account deletion.", "error");
      document.getElementById("delete-account-confirmation").focus();
      return;
    }

    deleteForm.dataset.submitting = "true";
    confirmDeleteButton.disabled = true;
    cancelDeleteButton.disabled = true;
    confirmDeleteButton.textContent = "Deleting account...";
    setStatus(deleteStatus, "");
    try {
      await apiRequest("/account", "DELETE", { currentPassword, confirmation });
      const currentUser = readJsonStorage("currentUser", null);
      if (currentUser && currentUser.email) {
        localStorage.removeItem(`cloudfolio_profile_${String(currentUser.email).toLowerCase()}`);
      }
      localStorage.removeItem("currentUser");
      localStorage.removeItem("all_resumes");
      localStorage.removeItem("public_resumes_cache");
      setStatus(deleteStatus, "Your account has been deleted. Redirecting to sign in...", "success");
      await new Promise((resolve) => window.setTimeout(resolve, 1400));
      window.location.replace("login.html");
    } catch (error) {
      setStatus(deleteStatus, error.message || "Account deletion did not finish. You can retry from this page.", "error");
      deleteForm.dataset.submitting = "false";
      confirmDeleteButton.disabled = false;
      cancelDeleteButton.disabled = false;
      confirmDeleteButton.textContent = "Permanently delete account";
    }
  });

  loadProfile();
})();
