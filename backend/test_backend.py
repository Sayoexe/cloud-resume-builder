
import json
import traceback

from lambda_function import (
    register_user,
    login_user,
    create_resume,
    get_my_resumes,
    update_resume,
    delete_resume,
    set_resume_visibility,
    get_public_resumes,
    increment_resume_view
)


# ==========================================
# TEST USER DETAILS
# ==========================================

TEST_EMAIL = "testuser20261206@example.com"

TEST_USER = {
    "email": TEST_EMAIL,
    "name": "Test User",
    "password": "TestPassword123!"
}

RESUME_ID = None


# ==========================================
# HELPER FUNCTION
# ==========================================

def show_result(test_name, result, expected=None):

    status = result.get("statusCode")

    print(f"\n{test_name}: {status}")
    print("Response:", result.get("body"))

    if expected is not None:
        if status == expected:
            print("Result: PASS")
        else:
            print(f"Result: FAIL (Expected {expected}, got {status})")

    print("-" * 60)


def get_response_data(result):

    try:
        return json.loads(result.get("body", "{}"))
    except json.JSONDecodeError:
        return {}


# ==========================================
# 1. AUTHENTICATION TESTING
# ==========================================

print("\n========== 1. AUTHENTICATION TESTING ==========\n")

register_result = register_user(TEST_USER)
show_result("Registration", register_result, 201)

duplicate_result = register_user(TEST_USER)
show_result("Duplicate Registration", duplicate_result, 409)

login_result = login_user({
    "email": TEST_EMAIL,
    "password": TEST_USER["password"]
})

show_result("Correct Login", login_result, 200)
SESSION_TOKEN = get_response_data(login_result).get("sessionToken")

wrong_login = login_user({
    "email": TEST_EMAIL,
    "password": "WrongPassword123!"
})

show_result("Wrong Password", wrong_login, 401)

unknown_login = login_user({
    "email": "unknown@example.com",
    "password": "SomePassword123!"
})

show_result("Unknown User", unknown_login, 401)


# ==========================================
# 2. CREATE RESUME TESTING
# ==========================================

print("\n========== 2. CREATE RESUME TESTING ==========\n")

test_resume = {
    "ownerEmail": TEST_EMAIL,
    "title": "My First Resume",
    "content": {
        "fullName": "Test User",
        "skills": ["Python", "Java", "AWS"],
        "education": "BCA",
        "experience": "Fresher"
    }
}

create_result = create_resume(
    test_resume,
    {"Authorization": f"Bearer {SESSION_TOKEN}"}
)
show_result("Create Resume", create_result, 201)

if create_result["statusCode"] == 201:

    create_data = get_response_data(create_result)
    RESUME_ID = create_data.get("resumeId")

    print("Generated Resume ID:", RESUME_ID)

else:

    print("Resume creation failed. Skipping remaining resume tests.")


# ==========================================
# 3. VIEW MY RESUMES TESTING
# ==========================================

if RESUME_ID:

    print("\n========== 3. VIEW MY RESUMES TESTING ==========\n")

    my_resumes_result = get_my_resumes({
        "ownerEmail": TEST_EMAIL
    }, {"Authorization": f"Bearer {SESSION_TOKEN}"})

    show_result("View My Resumes", my_resumes_result, 200)


# ==========================================
# 4. UPDATE RESUME TESTING
# ==========================================

if RESUME_ID:

    print("\n========== 4. UPDATE RESUME TESTING ==========\n")

    update_result = update_resume({
        "resumeId": RESUME_ID,
        "ownerEmail": TEST_EMAIL,
        "title": "Updated My First Resume",
        "content": {
            "fullName": "Test User",
            "skills": ["Python", "Java", "AWS", "SQL"],
            "education": "BCA",
            "experience": "Fresher"
        }
    }, {"Authorization": f"Bearer {SESSION_TOKEN}"})

    show_result("Update Resume", update_result, 200)


# ==========================================
# 5. MAKE RESUME PUBLIC TESTING
# ==========================================

if RESUME_ID:

    print("\n========== 5. PUBLIC VISIBILITY TESTING ==========\n")

    visibility_result = set_resume_visibility({
        "resumeId": RESUME_ID,
        "ownerEmail": TEST_EMAIL,
        "isPublic": True
    }, {"Authorization": f"Bearer {SESSION_TOKEN}"})

    show_result("Make Resume Public", visibility_result, 200)


# ==========================================
# 6. VIEW PUBLIC RESUMES TESTING
# ==========================================

print("\n========== 6. VIEW PUBLIC RESUMES TESTING ==========\n")

public_result = get_public_resumes()
show_result("View Public Resumes", public_result, 200)


# ==========================================
# 7. INCREMENT RESUME VIEW COUNT
# ==========================================

if RESUME_ID:

    print("\n========== 7. VIEW COUNT TESTING ==========\n")

    try:

        # Check current resume before incrementing
        print("Testing Resume ID:", RESUME_ID)

        view_result = increment_resume_view({
            "resumeId": RESUME_ID
        })

        show_result("Increment Resume View", view_result, 200)

        view_data = get_response_data(view_result)

        if view_result["statusCode"] != 200:
            print("\nVIEW COUNT ERROR DETAILS:")
            print(json.dumps(view_data, indent=4))

    except Exception as e:

        print("View count test crashed:", str(e))
        traceback.print_exc()


# ==========================================
# 8. MAKE RESUME PRIVATE TESTING
# ==========================================

if RESUME_ID:

    print("\n========== 8. PRIVATE VISIBILITY TESTING ==========\n")

    private_result = set_resume_visibility({
        "resumeId": RESUME_ID,
        "ownerEmail": TEST_EMAIL,
        "isPublic": False
    }, {"Authorization": f"Bearer {SESSION_TOKEN}"})

    show_result("Make Resume Private", private_result, 200)


# ==========================================
# 9. DELETE RESUME TESTING
# ==========================================

if RESUME_ID:

    print("\n========== 9. DELETE RESUME TESTING ==========\n")

    delete_result = delete_resume(
        {"resumeId": RESUME_ID},
        {"Authorization": f"Bearer {SESSION_TOKEN}"}
    )

    show_result("Delete Resume", delete_result, 200)


# ==========================================
# FINAL RESULT
# ==========================================

print("\n========== ALL TESTS FINISHED ==========\n")
