
import json
import unittest
from unittest.mock import patch
from decimal import Decimal
from boto3.dynamodb.types import TypeDeserializer

from lambda_function import (
    MAX_FEEDBACK_PER_RESUME,
    SESSION_TTL_SECONDS,
    authenticate_session,
    change_account_password,
    create_resume,
    create_session_token,
    delete_account,
    delete_resume,
    delete_resume_feedback,
    get_account_profile,
    get_public_resumes,
    get_my_resumes,
    get_resume_feedback,
    hash_password,
    lambda_handler,
    login_user,
    register_user,
    set_resume_visibility,
    submit_resume_feedback,
    submit_platform_feedback,
    update_resume,
    update_account_profile,
    verify_password,
)

type_deserializer = TypeDeserializer()


def deserialize_dynamodb_values(values):
    return {
        name: type_deserializer.deserialize(value)
        for name, value in values.items()
    }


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
    def test_create_resume_persists_requested_visibility(self):
        headers = {"Authorization": "Bearer verified-token"}
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            for requested_visibility in (True, False):
                with self.subTest(is_public=requested_visibility):
                    result = create_resume({
                        "ownerEmail": "attacker@example.com",
                        "title": "Test resume",
                        "content": {},
                        "isPublic": requested_visibility
                    }, headers)

                    self.assertEqual(result["statusCode"], 201)
                    put_operation = transact_write.call_args.kwargs[
                        "TransactItems"
                    ][1]["Put"]
                    item = deserialize_dynamodb_values(put_operation["Item"])
                    self.assertEqual(item["ownerEmail"], "owner@example.com")
                    self.assertIs(item["isPublic"], requested_visibility)
                    self.assertTrue(item["resumeId"])
                    self.assertIn("createdAt", item)

    def test_create_resume_defaults_to_private(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            result = create_resume({
                "ownerEmail": "attacker@example.com",
                "title": "Test resume",
                "content": {}
            }, {"Authorization": "Bearer verified-token"})

        self.assertEqual(result["statusCode"], 201)
        put_operation = transact_write.call_args.kwargs["TransactItems"][1]["Put"]
        item = deserialize_dynamodb_values(put_operation["Item"])
        self.assertIs(item["isPublic"], False)
        self.assertEqual(
            item["ownerEmail"],
            "owner@example.com"
        )
        response_data = json.loads(result["body"])
        self.assertEqual(
            response_data["resume"]["resumeId"],
            response_data["resumeId"]
        )
        self.assertIs(response_data["resume"]["isPublic"], False)
        self.assertIn("createdAt", response_data["resume"])
        self.assertEqual(response_data["resume"]["title"], "Test resume")

    def test_create_resume_rejects_missing_authentication(self):
        with patch("lambda_function.authenticate_session", return_value=None), \
             patch(
                 "lambda_function.dynamodb.meta.client.transact_write_items"
             ) as transact_write:
            result = create_resume({
                "ownerEmail": "owner@example.com",
                "title": "Test resume",
                "content": {}
            }, {})

        self.assertEqual(result["statusCode"], 401)
        transact_write.assert_not_called()

    def test_create_resume_write_failure_is_not_reported_as_success(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items",
            side_effect=RuntimeError("DynamoDB unavailable")
        ):
            result = create_resume({
                "title": "Test resume",
                "content": {}
            }, {"Authorization": "Bearer verified-token"})

        self.assertEqual(result["statusCode"], 500)
        self.assertEqual(
            json.loads(result["body"])["message"],
            "Resume creation failed"
        )

    def test_create_resume_persists_all_builder_details(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            create_resume({
                "title": "Test resume",
                "content": {},
                "fullName": "Test Person",
                "contact": "test@example.com",
                "summary": "A professional summary",
                "experience": "Software engineer",
                "skills": "Python, AWS",
                "projects": "A resume builder",
                "education": "Computer Science",
                "certifications": "AWS Certified",
                "achievements": "Top contributor",
                "languages": "English",
                "template": "CSS/tpl-creative.css",
                "role": "Engineer",
                "score": 80,
                "isPublic": True
            }, {"Authorization": "Bearer verified-token"})

        put_operation = transact_write.call_args.kwargs["TransactItems"][1]["Put"]
        item = deserialize_dynamodb_values(put_operation["Item"])
        for field in (
            "fullName", "contact", "summary", "experience", "skills",
            "projects", "education", "certifications", "achievements",
            "languages", "template"
        ):
            self.assertIn(field, item["content"])
        self.assertEqual(item["role"], "Engineer")
        self.assertNotIn("score", item)

    def test_create_resume_route_passes_authentication_headers(self):
        headers = {"Authorization": "Bearer verified-token"}
        with patch(
            "lambda_function.create_resume",
            return_value={"statusCode": 201, "body": "{}"}
        ) as create:
            result = lambda_handler({
                "httpMethod": "POST",
                "path": "/resumes",
                "headers": headers,
                "body": json.dumps({"title": "Test resume"})
            }, None)

        self.assertEqual(result["statusCode"], 201)
        create.assert_called_once_with({"title": "Test resume"}, headers)


class UpdateResumeTests(unittest.TestCase):
    def test_update_resume_changes_existing_record_fields_for_verified_owner(self):
        content = {
            "fullName": "Test Person",
            "experience": "Senior engineer",
            "template": "CSS/tpl-creative.css",
            "legacyField": "Keep this data"
        }
        headers = {"Authorization": "Bearer verified-token"}
        with patch(
            "lambda_function.authenticate_session",
            return_value="test@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            result = update_resume({
                "resumeId": "existing-resume-id",
                "ownerEmail": "attacker@example.com",
                "title": "Test Person",
                "content": content,
                "role": "Engineer",
                "isPublic": False
            }, headers)

        self.assertEqual(result["statusCode"], 200)
        operation = transact_write.call_args.kwargs["TransactItems"][1]["Update"]
        values = deserialize_dynamodb_values(operation["ExpressionAttributeValues"])
        self.assertEqual(operation["Key"], {"resumeId": {"S": "existing-resume-id"}})
        self.assertEqual(values[":content"], content)
        self.assertEqual(values[":role"], "Engineer")
        self.assertEqual(values[":ownerEmail"], "test@example.com")
        self.assertIs(values[":isPublic"], False)
        self.assertIn("content", operation["UpdateExpression"])
        self.assertIn("role", operation["UpdateExpression"])
        self.assertIn("isPublic", operation["UpdateExpression"])

    def test_update_resume_rejects_invalid_visibility_without_writing(self):
        with patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            result = update_resume({
                "resumeId": "existing-resume-id",
                "ownerEmail": "test@example.com",
                "isPublic": "false"
            }, {})

        self.assertEqual(result["statusCode"], 400)
        transact_write.assert_not_called()


class AccountManagementTests(unittest.TestCase):
    def setUp(self):
        self.headers = {"Authorization": "Bearer verified-token"}
        self.email = "owner@example.com"

    def test_profile_is_read_from_authenticated_user_without_sensitive_fields(self):
        user = {
            "email": self.email,
            "name": "Resume Owner",
            "passwordHash": "private-hash",
            "salt": "private-salt"
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ), patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ) as get_user:
            result = get_account_profile(self.headers)

        self.assertEqual(result["statusCode"], 200)
        get_user.assert_called_once_with(
            Key={"email": self.email},
            ConsistentRead=True
        )
        self.assertEqual(
            json.loads(result["body"])["profile"],
            {"name": "Resume Owner", "email": self.email}
        )

    def test_profile_can_be_loaded_to_retry_incomplete_account_deletion(self):
        headers = self.headers
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ) as authenticate, patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {
                "email": self.email,
                "name": "Resume Owner",
                "accountStatus": "deleting"
            }}
        ):
            result = get_account_profile(headers)

        self.assertEqual(result["statusCode"], 200)
        authenticate.assert_called_once_with(
            headers,
            allow_deleting=True
        )
        self.assertIs(
            json.loads(result["body"])["deletionPending"],
            True
        )

    def test_profile_update_uses_authenticated_identity_and_validates_name(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ), patch("lambda_function.users_table.update_item") as update_user:
            result = update_account_profile({
                "name": "  Ada Example ",
                "email": "attacker@example.com"
            }, self.headers)

        self.assertEqual(result["statusCode"], 200)
        self.assertEqual(update_user.call_args.kwargs["Key"], {"email": self.email})
        self.assertEqual(
            update_user.call_args.kwargs["ExpressionAttributeValues"][":name"],
            "Ada Example"
        )
        self.assertEqual(
            json.loads(result["body"])["profile"]["email"],
            self.email
        )

        with patch("lambda_function.authenticate_session") as authenticate, \
             patch("lambda_function.users_table.update_item") as update_user:
            invalid = update_account_profile({"name": "Ada 123"}, self.headers)
        self.assertEqual(invalid["statusCode"], 400)
        authenticate.assert_not_called()
        update_user.assert_not_called()

    def test_password_change_verifies_current_password_and_returns_new_session(self):
        old_salt = b"unit-test-salt!!"
        old_hash = hash_password("current-password", old_salt)
        user = {
            "email": self.email,
            "salt": old_salt.hex(),
            "passwordHash": old_hash
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ), patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ), patch("lambda_function.users_table.update_item") as update_user:
            result = change_account_password({
                "currentPassword": "current-password",
                "newPassword": "a-new-password",
                "confirmPassword": "a-new-password"
            }, self.headers)

        self.assertEqual(result["statusCode"], 200)
        body = json.loads(result["body"])
        self.assertNotIn("passwordHash", body)
        self.assertNotIn("salt", body)
        values = update_user.call_args.kwargs["ExpressionAttributeValues"]
        self.assertTrue(verify_password({
            "salt": values[":salt"],
            "passwordHash": values[":passwordHash"]
        }, "a-new-password"))
        with patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {
                "passwordHash": values[":passwordHash"],
                "salt": values[":salt"]
            }}
        ):
            self.assertEqual(
                authenticate_session({
                    "Authorization": f"Bearer {body['sessionToken']}"
                }),
                self.email
            )

    def test_password_change_rejects_bad_current_password_and_mismatch(self):
        salt = b"unit-test-salt!!"
        user = {
            "email": self.email,
            "salt": salt.hex(),
            "passwordHash": hash_password("correct-password", salt)
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ), patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ), patch("lambda_function.users_table.update_item") as update_user:
            incorrect = change_account_password({
                "currentPassword": "wrong-password",
                "newPassword": "a-new-password",
                "confirmPassword": "a-new-password"
            }, self.headers)
            mismatch = change_account_password({
                "currentPassword": "correct-password",
                "newPassword": "a-new-password",
                "confirmPassword": "different-password"
            }, self.headers)
            too_short = change_account_password({
                "currentPassword": "correct-password",
                "newPassword": "short",
                "confirmPassword": "short"
            }, self.headers)

        self.assertEqual(incorrect["statusCode"], 401)
        self.assertEqual(mismatch["statusCode"], 400)
        self.assertEqual(too_short["statusCode"], 400)
        update_user.assert_not_called()

    def test_login_rejects_account_marked_for_deletion(self):
        salt = b"unit-test-salt!!"
        user = {
            "email": self.email,
            "name": "Resume Owner",
            "salt": salt.hex(),
            "passwordHash": hash_password("current-password", salt),
            "accountStatus": "deleting"
        }
        with patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ):
            result = login_user({
                "email": self.email,
                "password": "current-password"
            })

        self.assertEqual(result["statusCode"], 401)
        self.assertEqual(
            json.loads(result["body"])["message"],
            "Invalid email or password"
        )

    def test_account_deletion_requires_password_and_exact_confirmation(self):
        with patch("lambda_function.authenticate_session") as authenticate, \
             patch("lambda_function.users_table.get_item") as get_user, \
             patch("lambda_function.users_table.update_item") as update_user:
            missing_confirmation = delete_account({
                "currentPassword": "current-password",
                "confirmation": "delete"
            }, self.headers)
            missing_password = delete_account({
                "confirmation": "DELETE"
            }, self.headers)

        self.assertEqual(missing_confirmation["statusCode"], 400)
        self.assertEqual(missing_password["statusCode"], 400)
        authenticate.assert_not_called()
        get_user.assert_not_called()
        update_user.assert_not_called()

    def test_account_deletion_rejects_incorrect_current_password(self):
        salt = b"unit-test-salt!!"
        user = {
            "email": self.email,
            "salt": salt.hex(),
            "passwordHash": hash_password("correct-password", salt)
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ), patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ), patch("lambda_function.users_table.update_item") as update_user, \
             patch("lambda_function.resumes_table.scan") as scan_resumes:
            result = delete_account({
                "currentPassword": "wrong-password",
                "confirmation": "DELETE"
            }, self.headers)

        self.assertEqual(result["statusCode"], 401)
        update_user.assert_not_called()
        scan_resumes.assert_not_called()

    def test_delete_account_removes_only_authenticated_users_data(self):
        salt = b"unit-test-salt!!"
        user = {
            "email": self.email,
            "salt": salt.hex(),
            "passwordHash": hash_password("current-password", salt)
        }
        resumes = [
            {
                "resumeId": "public-owned-resume",
                "ownerEmail": self.email,
                "isPublic": True
            },
            {
                "resumeId": "private-owned-resume",
                "ownerEmail": self.email,
                "isPublic": False
            },
            {
                "resumeId": "other-users-resume",
                "ownerEmail": "other@example.com",
                "isPublic": True
            }
        ]
        feedback = [
            {"feedbackId": "owned-feedback", "userEmail": self.email},
            {"feedbackId": "other-feedback", "userEmail": "other@example.com"}
        ]
        with patch(
            "lambda_function.authenticate_session",
            return_value=self.email
        ) as authenticate, patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": user}
        ), patch("lambda_function.users_table.update_item") as mark_deleting, \
             patch("lambda_function.users_table.delete_item") as delete_user, \
             patch(
                 "lambda_function.resumes_table.scan",
                 return_value={"Items": resumes}
             ), patch(
                 "lambda_function.resumes_table.update_item"
             ) as make_private, patch(
                 "lambda_function.resumes_table.delete_item"
             ) as delete_resume_item, patch(
                 "lambda_function.feedback_table.scan",
                 return_value={"Items": feedback}
             ), patch(
                 "lambda_function.feedback_table.delete_item"
             ) as delete_feedback:
            result = delete_account({
                "email": "attacker@example.com",
                "currentPassword": "current-password",
                "confirmation": "DELETE"
            }, self.headers)

        self.assertEqual(result["statusCode"], 200)
        authenticate.assert_called_once_with(
            self.headers,
            allow_deleting=True
        )
        self.assertEqual(
            mark_deleting.call_args.kwargs["Key"],
            {"email": self.email}
        )
        make_private.assert_called_once()
        self.assertEqual(
            make_private.call_args.kwargs["Key"],
            {"resumeId": "public-owned-resume"}
        )
        deleted_resume_ids = {
            call.kwargs["Key"]["resumeId"]
            for call in delete_resume_item.call_args_list
        }
        self.assertEqual(
            deleted_resume_ids,
            {"public-owned-resume", "private-owned-resume"}
        )
        delete_feedback.assert_called_once()
        feedback_delete = delete_feedback.call_args.kwargs
        self.assertEqual(
            feedback_delete["Key"],
            {"feedbackId": "owned-feedback"}
        )
        self.assertIsNotNone(feedback_delete.get("ConditionExpression"))
        self.assertEqual(
            delete_user.call_args.kwargs["Key"],
            {"email": self.email}
        )

    def test_account_routes_forward_authentication_headers(self):
        headers = {"Authorization": "Bearer route-token"}
        cases = (
            ("GET", "/account/profile", None, "get_account_profile"),
            ("PUT", "/account/profile", {"name": "Ada Example"}, "update_account_profile"),
            ("PUT", "/account/password", {"currentPassword": "secret"}, "change_account_password"),
            ("DELETE", "/account", {"confirmation": "DELETE"}, "delete_account")
        )
        for method, path, payload, function_name in cases:
            with self.subTest(method=method, path=path), patch(
                f"lambda_function.{function_name}",
                return_value={"statusCode": 200, "body": "{}"}
            ) as route_handler:
                result = lambda_handler({
                    "httpMethod": method,
                    "path": path,
                    "headers": headers,
                    "body": json.dumps(payload) if payload is not None else None
                }, None)
                self.assertEqual(result["statusCode"], 200)
                if method == "GET":
                    route_handler.assert_called_once_with(headers)
                else:
                    route_handler.assert_called_once_with(payload, headers)


class DeleteResumeTests(unittest.TestCase):
    def test_delete_resume_rejects_invalid_ids(self):
        with patch("lambda_function.authenticate_session") as authenticate, \
             patch("lambda_function.resumes_table.get_item") as get_item, \
             patch("lambda_function.resumes_table.delete_item") as delete_item:
            for resume_id in ("", "  ", None, 42, "x" * 257):
                with self.subTest(resume_id=resume_id):
                    result = delete_resume({"resumeId": resume_id}, {})
                    self.assertEqual(result["statusCode"], 400)

        authenticate.assert_not_called()
        get_item.assert_not_called()
        delete_item.assert_not_called()

    def test_delete_resume_requires_authenticated_session(self):
        with patch("lambda_function.authenticate_session", return_value=None), \
             patch("lambda_function.resumes_table.get_item") as get_item, \
             patch("lambda_function.resumes_table.delete_item") as delete_item:
            result = delete_resume({"resumeId": "resume-1"}, {})

        self.assertEqual(result["statusCode"], 401)
        get_item.assert_not_called()
        delete_item.assert_not_called()

    def test_delete_resume_returns_not_found_without_deleting(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={}
        ) as get_item, patch(
            "lambda_function.resumes_table.delete_item"
        ) as delete_item:
            result = delete_resume({"resumeId": "resume-1"}, {})

        self.assertEqual(result["statusCode"], 404)
        get_item.assert_called_once_with(
            Key={"resumeId": "resume-1"},
            ConsistentRead=True
        )
        delete_item.assert_not_called()

    def test_delete_resume_forbids_another_users_resume(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "other@example.com"
            }}
        ), patch(
            "lambda_function.resumes_table.delete_item"
        ) as delete_item:
            result = delete_resume({
                "resumeId": "resume-1",
                "ownerEmail": "other@example.com"
            }, {})

        self.assertEqual(result["statusCode"], 403)
        delete_item.assert_not_called()

    def test_delete_resume_uses_verified_owner_without_client_owner_email(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "owner@example.com",
                "isPublic": True
            }}
        ) as get_item, patch(
            "lambda_function.resumes_table.delete_item"
        ) as delete_item:
            result = delete_resume(
                {"resumeId": "resume-1"},
                {"Authorization": "Bearer verified-token"}
            )

        self.assertEqual(result["statusCode"], 200)
        self.assertEqual(
            json.loads(result["body"])["message"],
            "Resume deleted successfully"
        )
        get_item.assert_called_once_with(
            Key={"resumeId": "resume-1"},
            ConsistentRead=True
        )
        delete_item.assert_called_once()
        self.assertEqual(
            delete_item.call_args.kwargs["Key"],
            {"resumeId": "resume-1"}
        )
        condition = delete_item.call_args.kwargs["ConditionExpression"].get_expression()
        self.assertEqual(condition["operator"], "=")
        self.assertEqual(condition["values"][0].name, "ownerEmail")
        self.assertEqual(condition["values"][1], "owner@example.com")

    def test_delete_resume_reports_dynamodb_failure(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "owner@example.com"
            }}
        ), patch(
            "lambda_function.resumes_table.delete_item",
            side_effect=RuntimeError("database unavailable")
        ):
            result = delete_resume({"resumeId": "resume-1"}, {})

        self.assertEqual(result["statusCode"], 500)

    def test_delete_resume_api_route_uses_id_and_verified_owner(self):
        headers = {"Authorization": "Bearer verified-token"}
        payload = {"resumeId": "resume-1"}
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ) as authenticate, patch(
            "lambda_function.resumes_table.get_item",
            return_value={"Item": {
                "resumeId": "resume-1",
                "ownerEmail": "owner@example.com"
            }}
        ) as get_item, patch(
            "lambda_function.resumes_table.delete_item"
        ) as delete_item:
            result = lambda_handler({
                "httpMethod": "DELETE",
                "path": "/resumes/delete",
                "headers": headers,
                "body": json.dumps(payload)
            }, None)

        self.assertEqual(result["statusCode"], 200)
        authenticate.assert_called_once_with(headers)
        get_item.assert_called_once_with(
            Key={"resumeId": "resume-1"},
            ConsistentRead=True
        )
        delete_item.assert_called_once()
        self.assertEqual(
            delete_item.call_args.kwargs["Key"],
            {"resumeId": "resume-1"}
        )


class PlatformFeedbackTests(unittest.TestCase):
    def test_platform_feedback_requires_an_authenticated_session(self):
        with patch("lambda_function.authenticate_session", return_value=None):
            result = submit_platform_feedback({
                "name": "Test Person",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": "A useful report"
            }, {})

        self.assertEqual(result["statusCode"], 401)

    def test_platform_feedback_validates_fields_before_writing(self):
        invalid_payloads = (
            {
                "name": "Test Person",
                "email": "test@example.com",
                "category": "Other",
                "rating": 4,
                "message": "Valid message"
            },
            {
                "name": "",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": "Valid message"
            },
            {
                "name": "Test\nPerson",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": "Valid message"
            },
            {
                "name": "Test Person",
                "email": "invalid-email",
                "category": "Bug Report",
                "rating": 4,
                "message": "Valid message"
            },
            {
                "name": "Test Person",
                "email": "a" * 250 + "@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": "Valid message"
            },
            {
                "name": "Test Person",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": True,
                "message": "Valid message"
            },
            {
                "name": "Test Person",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": " \x00 "
            },
            {
                "name": "Test Person",
                "email": "test@example.com",
                "category": "Bug Report",
                "rating": 4,
                "message": "x" * 2001
            }
        )

        with patch("lambda_function.authenticate_session", return_value="user@example.com"), \
             patch("lambda_function.feedback_table.put_item") as put_feedback:
            for payload in invalid_payloads:
                with self.subTest(payload=payload):
                    result = submit_platform_feedback(payload, {})
                    self.assertEqual(result["statusCode"], 400)

        put_feedback.assert_not_called()

    def test_platform_feedback_persists_edited_contact_and_verified_identity(self):
        payload = {
            "name": "  Edited Name  ",
            "email": "other@example.com",
            "category": " Bug Report ",
            "rating": 5,
            "message": "  The editor works well.  "
        }

        with patch(
            "lambda_function.authenticate_session",
            return_value="user@example.com"
        ), patch(
            "lambda_function.feedback_table.put_item"
        ) as put_feedback:
            result = submit_platform_feedback(payload, {"Authorization": "Bearer token"})

        self.assertEqual(result["statusCode"], 201)
        put_feedback.assert_called_once()
        call = put_feedback.call_args.kwargs
        self.assertEqual(call["ConditionExpression"], "attribute_not_exists(feedbackId)")
        entry = call["Item"]
        self.assertEqual(entry["userEmail"], "user@example.com")
        self.assertEqual(entry["submittedName"], "Edited Name")
        self.assertEqual(entry["submittedEmail"], "other@example.com")
        self.assertEqual(entry["category"], "Bug Report")
        self.assertEqual(entry["rating"], 5)
        self.assertEqual(entry["message"], "The editor works well.")
        self.assertTrue(entry["feedbackId"])
        self.assertTrue(entry["submittedAt"].endswith("+00:00"))

    def test_platform_feedback_reports_storage_failures(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="user@example.com"
        ), patch(
            "lambda_function.feedback_table.put_item",
            side_effect=RuntimeError("database unavailable")
        ):
            result = submit_platform_feedback({
                "name": "Ada Example",
                "email": "ada@example.com",
                "category": "General Feedback",
                "rating": 3,
                "message": "A useful message"
            }, {})

        self.assertEqual(result["statusCode"], 500)
        self.assertEqual(json.loads(result["body"])["message"], "Unable to submit feedback")

    def test_feedback_api_route_passes_request_headers(self):
        headers = {"Authorization": "Bearer test-token"}
        payload = {
            "feedbackType": "platform",
            "name": "Test Person",
            "email": "test@example.com",
            "category": "Feature Request",
            "rating": 4,
            "message": "A useful request"
        }
        with patch(
            "lambda_function.submit_platform_feedback",
            return_value={"statusCode": 201, "body": "{}"}
        ) as submit_feedback:
            result = lambda_handler({
                "httpMethod": "POST",
                "path": "/resumes/feedback",
                "headers": headers,
                "body": json.dumps(payload)
            }, None)

        self.assertEqual(result["statusCode"], 201)
        submit_feedback.assert_called_once_with(payload, headers)

    def test_feedback_api_route_preserves_legacy_resume_feedback(self):
        payload = {
            "resumeId": "public-resume-1",
            "rating": 5,
            "comment": "A helpful public resume comment"
        }
        with patch(
            "lambda_function.submit_resume_feedback",
            return_value={"statusCode": 201, "body": "{}"}
        ) as submit_feedback:
            result = lambda_handler({
                "httpMethod": "POST",
                "path": "/resumes/feedback",
                "body": json.dumps(payload)
            }, None)

        self.assertEqual(result["statusCode"], 201)
        submit_feedback.assert_called_once_with(payload)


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

    def test_visibility_switch_updates_only_the_verified_owner_resume(self):
        headers = {"Authorization": "Bearer verified-token"}
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.dynamodb.meta.client.transact_write_items"
        ) as transact_write:
            for is_public in (True, False):
                with self.subTest(is_public=is_public):
                    result = set_resume_visibility({
                        "resumeId": "resume-1",
                        "ownerEmail": "attacker@example.com",
                        "isPublic": is_public
                    }, headers)
                    self.assertEqual(result["statusCode"], 200)

        visibility_values = [
            deserialize_dynamodb_values(
                call.kwargs["TransactItems"][1]["Update"]["ExpressionAttributeValues"]
            )[":visibility"]
            for call in transact_write.call_args_list
        ]
        self.assertEqual(visibility_values, [True, False])
        for call in transact_write.call_args_list:
            operation = call.kwargs["TransactItems"][1]["Update"]
            values = deserialize_dynamodb_values(
                operation["ExpressionAttributeValues"]
            )
            self.assertEqual(values[":ownerEmail"], "owner@example.com")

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
                "ownerEmail": "owner@example.com",
                "isPublic": True,
                "score": 99,
                "feedback": [{"comment": "Private owner data"}]
            }]}
        ) as scan, patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {"accountStatus": "active"}}
        ):
            result = get_public_resumes()

        self.assertEqual(result["statusCode"], 200)
        self.assertIs(scan.call_args.kwargs["ConsistentRead"], True)
        resume = json.loads(result["body"])["resumes"][0]
        self.assertNotIn("score", resume)
        self.assertNotIn("feedback", resume)

    def test_public_resume_list_hides_resumes_of_deleting_accounts(self):
        with patch(
            "lambda_function.resumes_table.scan",
            return_value={"Items": [{
                "resumeId": "public-1",
                "ownerEmail": "deleting@example.com",
                "isPublic": True
            }]}
        ), patch(
            "lambda_function.users_table.get_item",
            return_value={"Item": {"accountStatus": "deleting"}}
        ) as get_user:
            result = get_public_resumes()

        self.assertEqual(result["statusCode"], 200)
        get_user.assert_called_once_with(
            Key={"email": "deleting@example.com"},
            ConsistentRead=True
        )
        response_data = json.loads(result["body"])
        self.assertEqual(response_data["count"], 0)
        self.assertEqual(response_data["resumes"], [])

    def test_owner_resume_list_keeps_resume_data_but_hides_feedback_and_legacy_score(self):
        private_item = {
            "resumeId": "resume-1",
            "ownerEmail": "owner@example.com",
            "isPublic": False,
            "content": {"fullName": "Resume Owner", "custom": "keep"},
            "score": 99,
            "feedback": [{"feedbackId": "private"}]
        }
        public_item = {
            "resumeId": "resume-2",
            "ownerEmail": "owner@example.com",
            "isPublic": True,
            "content": {"fullName": "Resume Owner"}
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.scan",
            return_value={"Items": [private_item, public_item]}
        ) as scan:
            result = get_my_resumes({
                "ownerEmail": "owner@example.com"
            }, {"Authorization": "Bearer verified-token"})

        self.assertEqual(result["statusCode"], 200)
        filter_values = scan.call_args.kwargs["FilterExpression"].get_expression()["values"]
        self.assertEqual(filter_values[0].name, "ownerEmail")
        self.assertEqual(filter_values[1], "owner@example.com")
        self.assertIs(scan.call_args.kwargs["ConsistentRead"], True)
        resumes = json.loads(result["body"])["resumes"]
        self.assertEqual([resume["resumeId"] for resume in resumes], ["resume-1", "resume-2"])
        self.assertEqual(
            {resume["isPublic"] for resume in resumes},
            {False, True}
        )
        self.assertEqual(resumes[0]["content"], private_item["content"])
        self.assertNotIn("score", resumes[0])
        self.assertNotIn("feedback", resumes[0])

    def test_owner_resume_list_requires_authentication(self):
        with patch("lambda_function.authenticate_session", return_value=None), \
             patch("lambda_function.resumes_table.scan") as scan:
            result = get_my_resumes({"ownerEmail": "owner@example.com"}, {})

        self.assertEqual(result["statusCode"], 401)
        scan.assert_not_called()

    def test_owner_resume_list_rejects_missing_or_mismatched_email(self):
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch("lambda_function.resumes_table.scan") as scan:
            missing = get_my_resumes(
                {},
                {"Authorization": "Bearer verified-token"}
            )
            mismatched = get_my_resumes(
                {"ownerEmail": "other@example.com"},
                {"Authorization": "Bearer verified-token"}
            )

        self.assertEqual(missing["statusCode"], 400)
        self.assertEqual(mismatched["statusCode"], 403)
        scan.assert_not_called()

    def test_owner_resume_list_paginates_and_serializes_decimal_values(self):
        page_one = {
            "resumeId": "resume-1",
            "ownerEmail": "owner@example.com",
            "isPublic": False,
            "views": Decimal("2")
        }
        page_two = {
            "resumeId": "resume-2",
            "ownerEmail": "owner@example.com",
            "isPublic": True,
            "views": Decimal("3")
        }
        with patch(
            "lambda_function.authenticate_session",
            return_value="owner@example.com"
        ), patch(
            "lambda_function.resumes_table.scan",
            side_effect=[
                {
                    "Items": [page_one],
                    "LastEvaluatedKey": {"resumeId": "resume-1"}
                },
                {"Items": [page_two]}
            ]
        ) as scan:
            result = get_my_resumes(
                {"ownerEmail": "owner@example.com"},
                {"Authorization": "Bearer verified-token"}
            )

        self.assertEqual(result["statusCode"], 200)
        self.assertEqual(scan.call_count, 2)
        self.assertTrue(all(
            call.kwargs["ConsistentRead"] is True
            for call in scan.call_args_list
        ))
        data = json.loads(result["body"])
        self.assertEqual(data["count"], 2)
        self.assertEqual([resume["resumeId"] for resume in data["resumes"]], [
            "resume-1",
            "resume-2"
        ])
        self.assertEqual([resume["views"] for resume in data["resumes"]], [2, 3])

    def test_owner_resume_list_route_passes_authentication_headers(self):
        headers = {"Authorization": "Bearer verified-token"}
        with patch(
            "lambda_function.get_my_resumes",
            return_value={"statusCode": 200, "body": "{}"}
        ) as get_resumes:
            result = lambda_handler({
                "httpMethod": "GET",
                "path": "/resumes/my",
                "headers": headers,
                "queryStringParameters": {"ownerEmail": "attacker@example.com"}
            }, None)

        self.assertEqual(result["statusCode"], 200)
        get_resumes.assert_called_once_with(
            {"ownerEmail": "attacker@example.com"},
            headers
        )


class RegisterUserValidationTests(unittest.TestCase):
    def test_registration_rejects_invalid_names_without_writing_to_dynamodb(self):
        invalid_names = ("", "   ", "Mridul123", "Mridul@", "Élodie")
        with patch("lambda_function.users_table.put_item") as put_item:
            for name in invalid_names:
                with self.subTest(name=name):
                    result = register_user({
                        "name": name,
                        "email": "mridul@example.com",
                        "password": "password123"
                    })
                    self.assertEqual(result["statusCode"], 400)

        put_item.assert_not_called()

    def test_registration_rejects_invalid_emails_without_writing_to_dynamodb(self):
        invalid_emails = ("mridul@gmail", "mridul.com", "mridul@", "mridul@@gmail.com")
        with patch("lambda_function.users_table.put_item") as put_item:
            for email in invalid_emails:
                with self.subTest(email=email):
                    result = register_user({
                        "name": "Mridul Saha",
                        "email": email,
                        "password": "password123"
                    })
                    self.assertEqual(result["statusCode"], 400)

        put_item.assert_not_called()

    @patch("lambda_function.users_table.put_item")
    @patch("lambda_function.hash_password", return_value="ab" * 32)
    def test_registration_accepts_valid_name_and_email_characters(
        self,
        hash_password_mock,
        put_item
    ):
        result = register_user({
            "name": "Mridul Saha",
            "email": "first.last+resume@sub.example.museum",
            "password": "password123"
        })

        self.assertEqual(result["statusCode"], 201)
        item = put_item.call_args.kwargs["Item"]
        self.assertEqual(item["name"], "Mridul Saha")
        self.assertEqual(item["email"], "first.last+resume@sub.example.museum")
        hash_password_mock.assert_called_once()
