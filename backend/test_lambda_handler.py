
import json
import unittest
from unittest.mock import patch

from lambda_function import create_resume, lambda_handler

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
