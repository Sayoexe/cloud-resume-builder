function changeTemplate() {
  const val = document.getElementById('jobProfile').value.split('|');
  document.getElementById('prev-role').innerText = val[0];
  document.getElementById('template-css').href = val[1];
  updateResume();
}

function updateResume() {
  const name = document.getElementById('fullName').value;
  const contact = document.getElementById('contact').value;
  const summary = document.getElementById('summary').value;
  const skills = document.getElementById('skills').value;
  const projects = document.getElementById('projects').value;
  const education = document.getElementById('education').value;

  document.getElementById('prev-name').innerText = name || "Your Name";
  document.getElementById('prev-contact').innerText = contact || "email@example.com | +91 9876543210";
  document.getElementById('prev-summary').innerText = summary || "Your professional summary appears here...";
  document.getElementById('prev-skills').innerText = skills || "AWS, Python, HTML, CSS";
  document.getElementById('prev-projects').innerText = projects || "Your project details appear here...";
  document.getElementById('prev-education').innerText = education || "Your degree & college";

  calculateATS(name, contact, summary, skills, projects, education);
}

function calculateATS(name, contact, summary, skills, projects, education) {
  let score = 0;
  let tips = [];

  if (name && contact.includes('@')) score += 20; else tips.push("Add email & links");
  if (contact.toLowerCase().includes('github') || contact.toLowerCase().includes('linkedin')) score += 15; else tips.push("Include GitHub/LinkedIn URL");
  if (skills.split(',').length >= 3 && skills.length > 5) score += 20; else tips.push("Add at least 3 skills");
  if (/\d+%|\d+\+|\d+ users|\d+ projects/i.test(projects)) score += 25; else tips.push("Add numbers/metrics in Projects (e.g. '40% faster')");
  if (summary.length > 20 && education.length > 5) score += 20; else tips.push("Complete Summary & Education");

  document.getElementById('ats-score').innerText = score;
  document.getElementById('ats-tip').innerText = tips.length ? "Tip: " + tips[0] : "Great job! Your resume is ATS-ready.";
  document.getElementById('score-ring').style.background =
    `conic-gradient(var(--primary) ${score}%, #eceef5 ${score}%)`;
}

function saveResume() {
  const user = JSON.parse(localStorage.getItem('currentUser') || '{"name":"Student"}');
  const resumes = JSON.parse(localStorage.getItem('all_resumes') || '[]');
  const jobInfo = document.getElementById('jobProfile').value.split('|');

  resumes.push({
    id: Date.now(),
    owner: user.name,
    name: document.getElementById('fullName').value || "Untitled Resume",
    role: jobInfo[0],
    template: jobInfo[1],
    contact: document.getElementById('contact').value,
    summary: document.getElementById('summary').value,
    skills: document.getElementById('skills').value,
    projects: document.getElementById('projects').value,
    education: document.getElementById('education').value,
    score: document.getElementById('ats-score').innerText,
    isPublic: document.getElementById('isPublic').checked,
    views: 0
  });

  localStorage.setItem('all_resumes', JSON.stringify(resumes));
  alert("Resume saved!");
  window.location.href = 'dashboard.html';
}