import base64
import hmac
import boto3
import hashlib
import secrets
import json
import uuid
import traceback
import time
import unicodedata

from decimal import Decimal
from datetime import datetime, timezone
from boto3.dynamodb.conditions import Attr


# ==========================================
# AWS DYNAMODB CONFIGURATION
# ==========================================

AWS_REGION = "ap-south-1"

dynamodb = boto3.resource(
    "dynamodb",
    region_name=AWS_REGION
)

users_table = dynamodb.Table("Users")
resumes_table = dynamodb.Table("Resumes")

HASH_ITERATIONS = 600000
SESSION_TTL_SECONDS = 12 * 60 * 60
MAX_FEEDBACK_PER_RESUME = 100
MAX_FEEDBACK_NAME_LENGTH = 80
MAX_FEEDBACK_COMMENT_LENGTH = 2000
MAX_RESUME_ITEM_JSON_BYTES = 350 * 1024


# ==========================================
# CUSTOM JSON ENCODER & CORS RESPONSE
# ==========================================

class DecimalEncoder(json.JSONEncoder):

    def default(self, obj):

        if isinstance(obj, Decimal):
            if obj % 1 == 0:
                return int(obj)
            return float(obj)

        return super().default(obj)


def json_response(status_code, data):

    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,x-api-key,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
        },
        "body": json.dumps(data, cls=DecimalEncoder)
    }


# ==========================================
# PASSWORD HASHING
# ==========================================

def hash_password(password, salt):

    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        HASH_ITERATIONS
    )

    return password_hash.hex()


def create_session_token(email, password_hash):

    claims = {
        "email": email,
        "exp": int(time.time()) + SESSION_TTL_SECONDS
    }
    encoded_claims = base64.urlsafe_b64encode(
        json.dumps(claims, separators=(",", ":")).encode("utf-8")
    ).rstrip(b"=").decode("ascii")
    signature = hmac.new(
        bytes.fromhex(password_hash),
        encoded_claims.encode("ascii"),
        hashlib.sha256
    ).digest()
    encoded_signature = base64.urlsafe_b64encode(signature).rstrip(b"=").decode("ascii")
    return encoded_claims + "." + encoded_signature


def authenticate_session(headers):

    if not isinstance(headers, dict):
        return None

    authorization = next(
        (
            value for name, value in headers.items()
            if isinstance(name, str) and name.lower() == "authorization"
        ),
        ""
    )
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None

    try:
        encoded_claims, encoded_signature = authorization[7:].split(".", 1)
        claims_bytes = base64.urlsafe_b64decode(
            encoded_claims + "=" * (-len(encoded_claims) % 4)
        )
        claims = json.loads(claims_bytes)
        if not isinstance(claims, dict):
            return None
        email = claims.get("email")
        expires_at = claims.get("exp")
        if (
            not isinstance(email, str)
            or not email
            or type(expires_at) is not int
            or expires_at <= int(time.time())
        ):
            return None

        user_response = users_table.get_item(
            Key={"email": email.lower()},
            ConsistentRead=True
        )
        user = user_response.get("Item")
        if not user or not user.get("passwordHash"):
            return None

        expected_signature = hmac.new(
            bytes.fromhex(user["passwordHash"]),
            encoded_claims.encode("ascii"),
            hashlib.sha256
        ).digest()
        provided_signature = base64.urlsafe_b64decode(
            encoded_signature + "=" * (-len(encoded_signature) % 4)
        )
        if not secrets.compare_digest(expected_signature, provided_signature):
            return None
        return email.lower()
    except (ValueError, TypeError, KeyError, json.JSONDecodeError):
        return None


def sanitize_feedback_text(value):

    return "".join(
        character for character in value
        if character in "\n\t" or not unicodedata.category(character).startswith("C")
    ).strip()


def resume_without_private_fields(resume):

    return {
        key: value for key, value in resume.items()
        if key not in ("score", "feedback")
    }


# ==========================================
# USER REGISTRATION
# ==========================================

def register_user(data):

    email = data.get("email", "").strip().lower()
    name = data.get("name", "").strip()
    password = data.get("password", "")

    if not email or not name or not password:
        return json_response(400, {
            "message": "All fields are required"
        })

    if len(password) < 8:
        return json_response(400, {
            "message": "Password must contain at least 8 characters"
        })

    salt = secrets.token_bytes(16)
    password_hash = hash_password(password, salt)

    try:

        users_table.put_item(
            Item={
                "email": email,
                "name": name,
                "passwordHash": password_hash,
                "salt": salt.hex(),
                "passwordIterations": HASH_ITERATIONS
            },
            ConditionExpression="attribute_not_exists(email)"
        )

        return json_response(201, {
            "message": "Registration successful",
            "sessionToken": create_session_token(email, password_hash)
        })

    except users_table.meta.client.exceptions.ConditionalCheckFailedException:

        return json_response(409, {
            "message": "Email already registered"
        })

    except Exception as e:

        print("Registration error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Registration failed",
            "error": str(e)
        })


# ==========================================
# USER LOGIN
# ==========================================

def login_user(data):

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return json_response(400, {
            "message": "Email and password are required"
        })

    try:

        response = users_table.get_item(
            Key={"email": email},
            ConsistentRead=True
        )

        user = response.get("Item")

        if not user:
            return json_response(401, {
                "message": "Invalid email or password"
            })

        salt = bytes.fromhex(user["salt"])

        incoming_hash = hash_password(password, salt)

        if not secrets.compare_digest(
            incoming_hash,
            user["passwordHash"]
        ):

            return json_response(401, {
                "message": "Invalid email or password"
            })

        return json_response(200, {
            "message": "Login successful",
            "email": user["email"],
            "name": user["name"],
            "sessionToken": create_session_token(
                user["email"],
                user["passwordHash"]
            )
        })

    except Exception as e:

        print("Login error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Login failed",
            "error": str(e)
        })


# ==========================================
# CREATE RESUME
# ==========================================

def create_resume(data):

    owner_email = data.get("ownerEmail", "").strip().lower()
    title = data.get("title", "").strip()
    content = data.get("content", {})
    is_public = data.get("isPublic", False)

    if not owner_email or not title:
        return json_response(400, {
            "message": "Owner email and title are required"
        })

    if not isinstance(is_public, bool):
        return json_response(400, {
            "message": "isPublic must be true or false"
        })

    if not isinstance(content, dict):
        return json_response(400, {
            "message": "Resume content must be an object"
        })

    content_fields = (
        "fullName",
        "contact",
        "summary",
        "skills",
        "projects",
        "education",
        "template"
    )
    content = {
        **{field: data[field] for field in content_fields if field in data},
        **content
    }

    try:

        resume_id = str(uuid.uuid4())
        current_time = datetime.now(timezone.utc).isoformat()
        item = {
            "resumeId": resume_id,
            "ownerEmail": owner_email,
            "title": title,
            "content": content,
            "isPublic": is_public,
            "views": 0,
            "createdAt": current_time,
            "updatedAt": current_time
        }

        for field in ("owner", "role"):
            if field in data:
                item[field] = data[field]

        resumes_table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(resumeId)"
        )

        return json_response(201, {
            "message": "Resume created successfully",
            "resumeId": resume_id
        })

    except Exception as e:

        print("Create resume error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Resume creation failed",
            "error": str(e)
        })


# ==========================================
# VIEW MY RESUMES
# ==========================================

def get_my_resumes(data):

    owner_email = data.get("ownerEmail", "").strip().lower()

    if not owner_email:
        return json_response(400, {
            "message": "Owner email is required"
        })

    try:

        response = resumes_table.scan(
            FilterExpression=Attr("ownerEmail").eq(owner_email)
        )

        items = response.get("Items", [])

        while "LastEvaluatedKey" in response:

            response = resumes_table.scan(
                FilterExpression=Attr("ownerEmail").eq(owner_email),
                ExclusiveStartKey=response["LastEvaluatedKey"]
            )

            items.extend(response.get("Items", []))

        return json_response(200, {
            "message": "Resumes retrieved successfully",
            "count": len(items),
            "resumes": [resume_without_private_fields(item) for item in items]
        })

    except Exception as e:

        print("Get resumes error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Unable to retrieve resumes",
            "error": str(e)
        })


# ==========================================
# UPDATE RESUME
# ==========================================

def update_resume(data):

    resume_id = data.get("resumeId", "")
    owner_email = data.get("ownerEmail", "").strip().lower()

    if not resume_id or not owner_email:
        return json_response(400, {
            "message": "Resume ID and owner email are required"
        })

    title = data.get("title")
    content = data.get("content")
    role = data.get("role")
    has_visibility = "isPublic" in data
    is_public = data.get("isPublic")

    if (
        title is None and content is None and role is None and not has_visibility
    ):
        return json_response(400, {
            "message": "No resume changes provided"
        })

    if title is not None and (
        not isinstance(title, str) or not title.strip()
    ):
        return json_response(400, {
            "message": "Title must be a non-empty string"
        })

    if content is not None and not isinstance(content, dict):
        return json_response(400, {
            "message": "Resume content must be an object"
        })

    if role is not None and (
        not isinstance(role, str) or not role.strip()
    ):
        return json_response(400, {
            "message": "Role must be a non-empty string"
        })

    if has_visibility and not isinstance(is_public, bool):
        return json_response(400, {
            "message": "isPublic must be true or false"
        })

    try:

        update_parts = []
        expression_values = {}
        expression_names = {}

        if title is not None:

            update_parts.append("#title = :title")
            expression_names["#title"] = "title"
            expression_values[":title"] = title.strip()

        if content is not None:

            update_parts.append("#content = :content")
            expression_names["#content"] = "content"
            expression_values[":content"] = content

        if role is not None:

            update_parts.append("#role = :role")
            expression_names["#role"] = "role"
            expression_values[":role"] = role.strip()

        if has_visibility:

            update_parts.append("#isPublic = :isPublic")
            expression_names["#isPublic"] = "isPublic"
            expression_values[":isPublic"] = is_public

        update_parts.append("#updatedAt = :updatedAt")
        expression_names["#updatedAt"] = "updatedAt"

        expression_values[":updatedAt"] = datetime.now(
            timezone.utc
        ).isoformat()

        resumes_table.update_item(
            Key={"resumeId": resume_id},
            UpdateExpression="SET " + ", ".join(update_parts),
            ConditionExpression=Attr("ownerEmail").eq(owner_email),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values
        )

        return json_response(200, {
            "message": "Resume updated successfully"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:

        return json_response(404, {
            "message": "Resume not found or access denied"
        })

    except Exception as e:

        print("Update resume error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Resume update failed",
            "error": str(e)
        })


# ==========================================
# DELETE RESUME
# ==========================================

def delete_resume(data):

    resume_id = data.get("resumeId", "")
    owner_email = data.get("ownerEmail", "").strip().lower()

    if not resume_id or not owner_email:
        return json_response(400, {
            "message": "Resume ID and owner email are required"
        })

    try:

        resumes_table.delete_item(
            Key={"resumeId": resume_id},
            ConditionExpression=Attr("ownerEmail").eq(owner_email)
        )

        return json_response(200, {
            "message": "Resume deleted successfully"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:

        return json_response(404, {
            "message": "Resume not found or access denied"
        })

    except Exception as e:

        print("Delete resume error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Resume deletion failed",
            "error": str(e)
        })


# ==========================================
# SET RESUME PUBLIC / PRIVATE
# ==========================================

def set_resume_visibility(data):

    resume_id = data.get("resumeId", "")
    owner_email = data.get("ownerEmail", "").strip().lower()
    is_public = data.get("isPublic")

    if not resume_id or not owner_email:
        return json_response(400, {
            "message": "Resume ID and owner email are required"
        })

    if not isinstance(is_public, bool):
        return json_response(400, {
            "message": "isPublic must be true or false"
        })

    try:

        resumes_table.update_item(
            Key={"resumeId": resume_id},
            UpdateExpression="SET isPublic = :visibility, updatedAt = :updatedAt",
            ConditionExpression=Attr("ownerEmail").eq(owner_email),
            ExpressionAttributeValues={
                ":visibility": is_public,
                ":updatedAt": datetime.now(timezone.utc).isoformat()
            }
        )

        return json_response(200, {
            "message": "Resume visibility updated"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:

        return json_response(404, {
            "message": "Resume not found or access denied"
        })

    except Exception as e:

        print("Visibility error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Unable to update visibility",
            "error": str(e)
        })


# ==========================================
# VIEW PUBLIC RESUMES
# ==========================================

def get_public_resumes():

    try:

        response = resumes_table.scan(
            FilterExpression=Attr("isPublic").eq(True),
            ConsistentRead=True
        )

        items = response.get("Items", [])

        while "LastEvaluatedKey" in response:

            response = resumes_table.scan(
                FilterExpression=Attr("isPublic").eq(True),
                ExclusiveStartKey=response["LastEvaluatedKey"],
                ConsistentRead=True
            )

            items.extend(response.get("Items", []))

        return json_response(200, {
            "message": "Public resumes retrieved successfully",
            "count": len(items),
            "resumes": [resume_without_private_fields(item) for item in items]
        })

    except Exception as e:

        print("Public resumes error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Unable to retrieve public resumes",
            "error": str(e)
        })


def submit_resume_feedback(data):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Feedback submission must be an object"
        })

    resume_id = data.get("resumeId")
    visitor_name = data.get("visitorName", "")
    comment = data.get("comment")
    rating = data.get("rating")

    if visitor_name is None:
        visitor_name = ""
    if not isinstance(resume_id, str) or not resume_id.strip() or len(resume_id) > 256:
        return json_response(400, {
            "message": "A valid resume ID is required"
        })

    if not isinstance(visitor_name, str):
        return json_response(400, {
            "message": "Visitor name must be text"
        })
    visitor_name = sanitize_feedback_text(visitor_name)
    if len(visitor_name) > MAX_FEEDBACK_NAME_LENGTH:
        return json_response(400, {
            "message": "Visitor name must be 80 characters or fewer"
        })

    if not isinstance(comment, str):
        return json_response(400, {
            "message": "Written feedback is required"
        })
    comment = sanitize_feedback_text(comment)
    if not comment or len(comment) > MAX_FEEDBACK_COMMENT_LENGTH:
        return json_response(400, {
            "message": "Feedback must contain 1 to 2000 characters"
        })

    if type(rating) is not int or not 1 <= rating <= 5:
        return json_response(400, {
            "message": "Rating must be a whole number from 1 to 5"
        })

    resume_id = resume_id.strip()
    feedback_entry = {
        "feedbackId": str(uuid.uuid4()),
        "visitorName": visitor_name or "Anonymous",
        "rating": rating,
        "comment": comment,
        "createdAt": datetime.now(timezone.utc).isoformat()
    }

    try:
        response = resumes_table.get_item(
            Key={"resumeId": resume_id},
            ConsistentRead=True
        )
        resume = response.get("Item")
        if not resume:
            return json_response(404, {
                "message": "Resume not found"
            })
        if resume.get("isPublic") is not True:
            return json_response(403, {
                "message": "Feedback is only accepted for public resumes"
            })

        current_feedback = resume.get("feedback", [])
        if not isinstance(current_feedback, list):
            return json_response(409, {
                "message": "Feedback is temporarily unavailable for this resume"
            })
        if len(current_feedback) >= MAX_FEEDBACK_PER_RESUME:
            return json_response(409, {
                "message": "This resume has reached its feedback limit"
            })

        projected_resume = dict(resume)
        projected_resume["feedback"] = current_feedback + [feedback_entry]
        estimated_size = len(json.dumps(
            projected_resume,
            cls=DecimalEncoder,
            ensure_ascii=False
        ).encode("utf-8"))
        if estimated_size > MAX_RESUME_ITEM_JSON_BYTES:
            return json_response(409, {
                "message": "This resume has reached its feedback storage limit"
            })

        resumes_table.update_item(
            Key={"resumeId": resume_id},
            UpdateExpression=(
                "SET #feedback = list_append("
                "if_not_exists(#feedback, :empty), :entry)"
            ),
            ConditionExpression=(
                Attr("isPublic").eq(True)
                & (
                    Attr("feedback").not_exists()
                    | Attr("feedback").size().lt(MAX_FEEDBACK_PER_RESUME)
                )
            ),
            ExpressionAttributeNames={
                "#feedback": "feedback"
            },
            ExpressionAttributeValues={
                ":empty": [],
                ":entry": [feedback_entry]
            }
        )

        return json_response(201, {
            "message": "Feedback submitted successfully"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:
        latest = resumes_table.get_item(
            Key={"resumeId": resume_id},
            ConsistentRead=True
        ).get("Item")
        if not latest or latest.get("isPublic") is not True:
            return json_response(403, {
                "message": "Feedback is only accepted for public resumes"
            })
        if len(latest.get("feedback", [])) >= MAX_FEEDBACK_PER_RESUME:
            return json_response(409, {
                "message": "This resume has reached its feedback limit"
            })
        return json_response(409, {
            "message": "Feedback could not be saved. Please try again"
        })

    except Exception as e:
        print("Feedback submission error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to submit feedback"
        })


def get_resume_feedback(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Feedback request must be an object"
        })

    resume_id = data.get("resumeId")
    if not isinstance(resume_id, str) or not resume_id.strip() or len(resume_id) > 256:
        return json_response(400, {
            "message": "Resume ID is required"
        })

    owner_email = authenticate_session(headers)
    if not owner_email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        response = resumes_table.get_item(
            Key={"resumeId": resume_id.strip()},
            ConsistentRead=True
        )
        resume = response.get("Item")
        if not resume or str(resume.get("ownerEmail", "")).lower() != owner_email:
            return json_response(404, {
                "message": "Resume not found"
            })

        feedback = resume.get("feedback", [])
        if not isinstance(feedback, list):
            return json_response(500, {
                "message": "Stored feedback is invalid"
            })
        return json_response(200, {
            "feedback": list(reversed(feedback))
        })

    except Exception as e:
        print("Feedback retrieval error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to retrieve feedback"
        })


def delete_resume_feedback(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Feedback deletion must be an object"
        })

    resume_id = data.get("resumeId")
    feedback_id = data.get("feedbackId")
    if (
        not isinstance(resume_id, str) or not resume_id.strip()
        or len(resume_id) > 256
        or not isinstance(feedback_id, str) or not feedback_id.strip()
        or len(feedback_id) > 128
    ):
        return json_response(400, {
            "message": "Resume ID and feedback ID are required"
        })

    owner_email = authenticate_session(headers)
    if not owner_email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        response = resumes_table.get_item(
            Key={"resumeId": resume_id.strip()},
            ConsistentRead=True
        )
        resume = response.get("Item")
        if not resume or str(resume.get("ownerEmail", "")).lower() != owner_email:
            return json_response(404, {
                "message": "Resume not found"
            })

        feedback = resume.get("feedback", [])
        if not isinstance(feedback, list):
            return json_response(500, {
                "message": "Stored feedback is invalid"
            })
        feedback_index = next(
            (
                index for index, entry in enumerate(feedback)
                if isinstance(entry, dict)
                and entry.get("feedbackId") == feedback_id
            ),
            None
        )
        if feedback_index is None:
            return json_response(404, {
                "message": "Feedback not found"
            })

        resumes_table.update_item(
            Key={"resumeId": resume_id.strip()},
            UpdateExpression=f"REMOVE #feedback[{feedback_index}]",
            ConditionExpression=(
                "#ownerEmail = :ownerEmail AND "
                f"#feedback[{feedback_index}].#feedbackId = :feedbackId"
            ),
            ExpressionAttributeNames={
                "#ownerEmail": "ownerEmail",
                "#feedback": "feedback",
                "#feedbackId": "feedbackId"
            },
            ExpressionAttributeValues={
                ":ownerEmail": owner_email,
                ":feedbackId": feedback_id
            }
        )
        return json_response(200, {
            "message": "Feedback deleted successfully"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(409, {
            "message": "Feedback changed. Refresh and try again"
        })
    except Exception as e:
        print("Feedback deletion error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to delete feedback"
        })


# ==========================================
# INCREMENT RESUME VIEW COUNT
# ==========================================

def increment_resume_view(data):

    resume_id = data.get("resumeId", "")

    if not resume_id:
        return json_response(400, {
            "message": "Resume ID is required"
        })

    try:

        # Step 1: Check whether resume exists
        response = resumes_table.get_item(
            Key={"resumeId": resume_id},
            ConsistentRead=True
        )

        resume = response.get("Item")

        if not resume:
            return json_response(404, {
                "message": "Resume not found"
            })

        # Step 2: Check public visibility
        if resume.get("isPublic") is not True:
            return json_response(403, {
                "message": "Resume is not public"
            })

        # Step 3: Increment views
        resumes_table.update_item(
            Key={"resumeId": resume_id},
            UpdateExpression="SET #views = if_not_exists(#views, :zero) + :one",
            ExpressionAttributeNames={
                "#views": "views"
            },
            ExpressionAttributeValues={
                ":zero": 0,
                ":one": 1
            }
        )

        return json_response(200, {
            "message": "View count updated successfully"
        })

    except Exception as e:

        print("View count error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Unable to update view count",
            "error": str(e)
        })


# ==========================================
# AWS LAMBDA HANDLER
# ==========================================

def lambda_handler(event, context):

    try:
        # Get HTTP method and request path
        http_method = event.get("httpMethod", "")
        path = event.get("path", "")

        # Support API Gateway HTTP API payload format 2.0
        if not http_method:
            http_method = event.get("requestContext", {}).get(
                "http", {}
            ).get("method", "")

        if not path:
            path = event.get("rawPath", "")

        # Handle browser CORS preflight checks
        if http_method == "OPTIONS":
            return json_response(200, {"message": "CORS preflight OK"})

        # Parse request body
        body = event.get("body")

        if isinstance(body, str):
            data = json.loads(body) if body else {}
        elif isinstance(body, dict):
            data = body
        else:
            data = {}

        # Merge URL query parameters (e.g., GET /resumes/my?ownerEmail=...)
        query_params = event.get("queryStringParameters") or {}
        if isinstance(query_params, dict):
            data = {**query_params, **data}

        # Route requests
        routes = {
            ("POST", "/register"): lambda: register_user(data),
            ("POST", "/login"): lambda: login_user(data),
            ("POST", "/resumes"): lambda: create_resume(data),
            ("GET", "/resumes/my"): lambda: get_my_resumes(data),
            ("PUT", "/resumes/update"): lambda: update_resume(data),
            ("DELETE", "/resumes/delete"): lambda: delete_resume(data),
            ("PUT", "/resumes/visibility"): lambda: set_resume_visibility(data),
            ("GET", "/resumes/public"): lambda: get_public_resumes(),
            ("POST", "/resumes/feedback"): lambda: submit_resume_feedback(data),
            ("GET", "/resumes/feedback"): lambda: get_resume_feedback(
                data,
                event.get("headers") or {}
            ),
            ("DELETE", "/resumes/feedback"): lambda: delete_resume_feedback(
                data,
                event.get("headers") or {}
            ),
            ("POST", "/resumes/view"): lambda: increment_resume_view(data)
        }

        print("DEBUG ROUTE:", repr(http_method), repr(path))
        handler = routes.get((http_method, path))

        if handler:
            return handler()

        return json_response(404, {
            "message": "Route not found"
        })

    except json.JSONDecodeError:
        return json_response(400, {
            "message": "Invalid JSON request body"
        })

    except Exception as e:
        print("Lambda handler error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Internal server error"
        })