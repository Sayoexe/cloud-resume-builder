
import json
import unittest
from unittest.mock import patch

from lambda_function import (
    MAX_FEEDBACK_PER_RESUME,
    SESSION_TTL_SECONDS,
    authenticate_session,
    create_resume,
    create_session_token,
    delete_resume_feedback,
    get_public_resumes,
    get_my_resumes,
    get_resume_feedback,
    hash_password,
    lambda_handler,
    login_user,
    set_resume_visibility,
    submit_resume_feedback,
    update_resume,
)

# Test 1: Unknown route
event = {
    "httpMethod": "GET",
    "path": "/invalid-route",
    "body": None
}

response = lambda_handler(event, None)

print("Status:", response["statusCode"])
print("Response:", response["body"])

assert response["statusCode"] == 404

print("\nLambda handler routing test passed!")


class CreateResumeVisibilityTests(unittest.TestCase):
    @patch("lambda_function.resumes_table.put_item")
    def test_create_resume_persists_requested_visibility(self, put_item):
        for requested_visibility in (True, False):
            with self.subTest(is_public=requested_visibility):
                result = create_resume({
                    "ownerEmail": "test@example.com",
                    "title": "Test resume",
                    "content": {},
                    "isPublic": requested_visibility
                })

                self.assertEqual(result["statusCode"], 201)
                self.assertIs(
                    put_item.call_args.kwargs["Item"]["isPublic"],
                    requested_visibility
                )

    @patch("lambda_function.resumes_table.put_item")
    def test_create_resume_defaults_to_private(self, put_item):
        result = create_resume({
            "ownerEmail": "test@example.com",
            "title": "Test resume",
            "content": {}
        })

        self.assertEqual(result["statusCode"], 201)
        self.assertIs(put_item.call_args.kwargs["Item"]["isPublic"], False)

    @patch("lambda_function.resumes_table.put_item")
    def test_create_resume_persists_flat_builder_details(self, put_item):
        create_resume({
            "ownerEmail": "test@example.com",
            "title": "Test resume",
            "fullName": "Test Person",
            "contact": "test@example.com",
            "summary": "A professional summary",
            "skills": "Python, AWS",
            "projects": "A resume builder",
            "education": "Computer Science",
            "role": "Engineer",
            "score": 80,
            "isPublic": True
        })

        item = put_item.call_args.kwargs["Item"]
        self.assertEqual(item["content"]["fullName"], "Test Person")
        self.assertEqual(item["content"]["summary"], "A professional summary")
        self.assertEqual(item["content"]["skills"], "Python, AWS")
        self.assertEqual(item["content"]["projects"], "A resume builder")
        self.assertEqual(item["content"]["education"], "Computer Science")
        self.assertEqual(item["role"], "Engineer")
        self.assertNotIn("score", item)


class UpdateResumeTests(unittest.TestCase):
    @patch("lambda_function.resumes_table.update_item")
    def test_update_resume_changes_existing_record_fields(self, update_item):
        content = {
            "fullName": "Test Person",
            "experience": "Senior engineer",
            "template": "CSS/tpl-creative.css",
            "legacyField": "Keep this data"
        }
        result = update_resume({
            "resumeId": "existing-resume-id",
            "ownerEmail": "test@example.com",
            "title": "Test Person",
            "content": content,
            "role": "Engineer",
            "isPublic": False
        })

        self.assertEqual(result["statusCode"], 200)
        update_item.assert_called_once()
        call = update_item.call_args.kwargs
        self.assertEqual(call["Key"], {"resumeId": "existing-resume-id"})
        self.assertEqual(call["ExpressionAttributeValues"][":content"], content)
        self.assertEqual(call["ExpressionAttributeValues"][":role"], "Engineer")
        self.assertIs(call["ExpressionAttributeValues"][":isPublic"], False)
        self.assertIn("content", call["UpdateExpression"])
        self.assertIn("role", call["UpdateExpression"])
        self.assertIn("isPublic", call["UpdateExpression"])

    @patch("lambda_function.resumes_table.update_item")
    def test_update_resume_rejects_invalid_visibility_without_writing(self, update_item):
        result = update_resume({
            "resumeId": "existing-resume-id",
            "ownerEmail": "test@example.com",
            "isPublic": "false"
        })

        self.assertEqual(result["statusCode"], 400)
        update_item.assert_not_called()


class ResumeFeedbackTests(unittest.TestCase):
    def test_private_resume_rejects_feedback_before_update(self):
        with patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {"resumeId": "private-1", "isPublic": False}}
        ) as get_item, patch("lambda_function.resumes_table.update_item") as update_item:
            result = submit_resume_feedback({
                "resumeId": "private-1",
                "rating": 5,
                "comment": "A helpful suggestion"
            })

        self.assertEqual(result["statusCode"], 403)
        get_item.assert_called_once()
        update_item.assert_not_called()

    def test_private_feedback_request_through_api_route_is_rejected(self):
        event = {
            "httpMethod": "POST",
            "path": "/resumes/feedback",
            "body": json.dumps({
                "resumeId": "private-1",
                "rating": 5,
                "comment": "A helpful suggestion"
            })
        }
        with patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {"resumeId": "private-1", "isPublic": False}}
        ), patch("lambda_function.resumes_table.update_item") as update_item:
            result = lambda_handler(event, None)

        self.assertEqual(result["statusCode"], 403)
        update_item.assert_not_called()

    def test_public_resume_accepts_sanitized_feedback_with_atomic_visibility_check(self):
        resume = {"resumeId": "public-1", "isPublic": True, "feedback": []}
        with patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": resume}
        ), patch("lambda_function.resumes_table.update_item") as update_item:
            result = submit_resume_feedback({
                "resumeId": "public-1",
                "visitorName": "  Visitor\u0000 One ",
                "rating": 4,
                "comment": "Helpful\u0000 suggestion"
            })

        self.assertEqual(result["statusCode"], 201)
        call = update_item.call_args.kwargs
        self.assertIn("list_append", call["UpdateExpression"])
        self.assertEqual(call["ExpressionAttributeValues"][":entry"][0]["visitorName"], "Visitor One")
        self.assertEqual(call["ExpressionAttributeValues"][":entry"][0]["comment"], "Helpful suggestion")
        self.assertEqual(call["ExpressionAttributeValues"][":entry"][0]["rating"], 4)
        self.assertIsNotNone(call["ConditionExpression"])

    @patch("lambda_function.resumes_table.update_item")
    def test_visibility_switch_updates_public_feedback_availability(self, update_item):
        for is_public in (True, False):
            with self.subTest(is_public=is_public):
                result = set_resume_visibility({
                    "resumeId": "resume-1",
                    "ownerEmail": "owner@example.com",
                    "isPublic": is_public
                })
                self.assertEqual(result["statusCode"], 200)

        visibility_values = [
            call.kwargs["ExpressionAttributeValues"][":visibility"]
            for call in update_item.call_args_list
        ]
        self.assertEqual(visibility_values, [True, False])

    def test_feedback_limit_and_rating_validation_are_enforced(self):
        existing_feedback = [{"feedbackId": str(index)} for index in range(MAX_FEEDBACK_PER_RESUME)]
        with patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "public-1",
                "isPublic": True,
                "feedback": existing_feedback
            }}
        ), patch("lambda_function.resumes_table.update_item") as update_item:
            full_result = submit_resume_feedback({
                "resumeId": "public-1",
                "rating": 5,
                "comment": "A helpful suggestion"
            })

        self.assertEqual(full_result["statusCode"], 409)
        update_item.assert_not_called()
        invalid_result = submit_resume_feedback({
            "resumeId": "public-1",
            "rating": True,
            "comment": "A helpful suggestion"
        })
        self.assertEqual(invalid_result["statusCode"], 400)

    def test_owner_token_is_required_for_feedback_management(self):
        with patch("lambda_function.resumes_table.get_item") as get_item:
            result = get_resume_feedback({"resumeId": "resume-1"}, {})

        self.assertEqual(result["statusCode"], 401)
        get_item.assert_not_called()

    def test_login_issues_a_verifiable_session_token(self):
        salt = b"unit-test-salt!!"
        password_hash = hash_password("valid-password", salt)
        user = {
            "email": "owner@example.com",
            "name": "Resume Owner",
            "salt": salt.hex(),
            "passwordHash": password_hash
        }
        with patch("lambda_function.users_table.get_item", return_value={"Item": user}):
            result = login_user({
                "email": "OWNER@example.com",
                "password": "valid-password"
            })

        self.assertEqual(result["statusCode"], 200)
        token = json.loads(result["body"])["sessionToken"]
        with patch("lambda_function.users_table.get_item", return_value={"Item": user}):
            self.assertEqual(
                authenticate_session({"Authorization": f"Bearer {token}"}),
                "owner@example.com"
            )

    def test_authenticated_owner_can_view_and_delete_feedback(self):
        password_hash = "ab" * 32
        token = create_session_token("owner@example.com", password_hash)
        headers = {"Authorization": f"Bearer {token}"}
        feedback = [{
            "feedbackId": "feedback-1",
            "visitorName": "Visitor",
            "rating": 5,
            "comment": "Clear and concise"
        }]

        with patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {"passwordHash": password_hash}}
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "owner@example.com",
                "feedback": feedback
            }}
        ):
            view_result = get_resume_feedback({"resumeId": "resume-1"}, headers)

        self.assertEqual(view_result["statusCode"], 200)
        self.assertEqual(json.loads(view_result["body"])["feedback"], feedback)

        with patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {"passwordHash": password_hash}}
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "owner@example.com",
                "feedback": feedback
            }}
        ), patch("lambda_function.resumes_table.update_item") as update_item:
            delete_result = delete_resume_feedback({
                "resumeId": "resume-1",
                "feedbackId": "feedback-1"
            }, headers)

        self.assertEqual(delete_result["statusCode"], 200)
        self.assertIn("REMOVE #feedback[0]", update_item.call_args.kwargs["UpdateExpression"])
        self.assertEqual(
            update_item.call_args.kwargs["ExpressionAttributeValues"][":ownerEmail"],
            "owner@example.com"
        )

    def test_other_user_cannot_view_or_delete_feedback(self):
        password_hash = "cd" * 32
        token = create_session_token("attacker@example.com", password_hash)
        headers = {"Authorization": f"Bearer {token}"}
        other_resume = {
            "resumeId": "resume-1",
            "ownerEmail": "owner@example.com",
            "feedback": [{"feedbackId": "feedback-1"}]
        }

        with patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {"passwordHash": password_hash}}
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": other_resume}
        ), patch("lambda_function.resumes_table.update_item") as update_item:
            view_result = get_resume_feedback({"resumeId": "resume-1"}, headers)
            delete_result = delete_resume_feedback({
                "resumeId": "resume-1",
                "feedbackId": "feedback-1"
            }, headers)

        self.assertEqual(view_result["statusCode"], 404)
        self.assertEqual(delete_result["statusCode"], 404)
        update_item.assert_not_called()

    def test_expired_session_token_is_rejected(self):
        password_hash = "ef" * 32
        with patch("lambda_function.time.time", return_value=1000):
            token = create_session_token("owner@example.com", password_hash)
        with patch(
            "lambda_function.users_table.get_item"
        ) as get_user, patch(
            "lambda_function.time.time",
            return_value=1000 + SESSION_TTL_SECONDS + 1
        ):
            result = authenticate_session({"authorization": f"Bearer {token}"})

        self.assertIsNone(result)
        get_user.assert_not_called()

    def test_public_resume_list_does_not_expose_legacy_scores_or_feedback(self):
        with patch(
            "lambda_function.resumes_table.scan",
            return_value={"Items": [{
                "resumeId": "public-1",
                "isPublic": True,
                "score": 99,
                "feedback": [{"comment": "Private owner data"}]
            }]}
        ) as scan:
            result = get_public_resumes()

        self.assertEqual(result["statusCode"], 200)
        self.assertIs(scan.call_args.kwargs["ConsistentRead"], True)
        resume = json.loads(result["body"])["resumes"][0]
        self.assertNotIn("score", resume)
        self.assertNotIn("feedback", resume)

    def test_owner_resume_list_keeps_resume_data_but_hides_feedback_and_legacy_score(self):
        item = {
            "resumeId": "resume-1",
            "ownerEmail": "owner@example.com",
            "content": {"fullName": "Resume Owner", "custom": "keep"},
            "score": 99,
            "feedback": [{"feedbackId": "private"}]
        }
        with patch(
            "lambda_function.resumes_table.scan",
            return_value={"Items": [item]}
        ):
            result = get_my_resumes({"ownerEmail": "owner@example.com"})

        self.assertEqual(result["statusCode"], 200)
        resume = json.loads(result["body"])["resumes"][0]
        self.assertEqual(resume["content"], item["content"])
        self.assertNotIn("score", resume)
        self.assertNotIn("feedback", resume)
