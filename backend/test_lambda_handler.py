
import json
import unittest
from unittest.mock import patch

from lambda_function import create_resume, lambda_handler, update_resume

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
        self.assertEqual(item["score"], 80)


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
            "score": 85,
            "isPublic": False
        })

        self.assertEqual(result["statusCode"], 200)
        update_item.assert_called_once()
        call = update_item.call_args.kwargs
        self.assertEqual(call["Key"], {"resumeId": "existing-resume-id"})
        self.assertEqual(call["ExpressionAttributeValues"][":content"], content)
        self.assertEqual(call["ExpressionAttributeValues"][":role"], "Engineer")
        self.assertEqual(call["ExpressionAttributeValues"][":score"], 85)
        self.assertIs(call["ExpressionAttributeValues"][":isPublic"], False)
        self.assertIn("content", call["UpdateExpression"])
        self.assertIn("role", call["UpdateExpression"])
        self.assertIn("score", call["UpdateExpression"])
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
