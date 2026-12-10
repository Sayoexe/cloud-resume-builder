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
import re

from email.errors import HeaderParseError
from email.headerregistry import Address
from decimal import Decimal
from datetime import datetime, timezone
from boto3.dynamodb.conditions import Attr
from boto3.dynamodb.types import TypeSerializer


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
feedback_table = dynamodb.Table("Feedback")
dynamodb_serializer = TypeSerializer()

HASH_ITERATIONS = 600000
SESSION_TTL_SECONDS = 12 * 60 * 60
MAX_FEEDBACK_PER_RESUME = 100
MAX_FEEDBACK_NAME_LENGTH = 80
MAX_FEEDBACK_EMAIL_LENGTH = 254
MAX_FEEDBACK_COMMENT_LENGTH = 2000
PLATFORM_FEEDBACK_CATEGORIES = frozenset({
    "Bug Report",
    "Feature Request",
    "UI/UX Suggestion",
    "General Feedback"
})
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


def verify_password(user, password):

    if not isinstance(user, dict) or not isinstance(password, str):
        return False

    try:
        salt = bytes.fromhex(user["salt"])
        stored_hash = user["passwordHash"]
        if not isinstance(stored_hash, str):
            return False
        incoming_hash = hash_password(password, salt)
    except (KeyError, TypeError, ValueError):
        return False

    return secrets.compare_digest(incoming_hash, stored_hash)


def sanitize_for_dynamodb(value):

    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: sanitize_for_dynamodb(v) for k, v in value.items()}
    if isinstance(value, list):
        return [sanitize_for_dynamodb(v) for v in value]
    return value


def serialize_dynamodb_item(item):

    clean_item = sanitize_for_dynamodb(item)
    return {
        name: dynamodb_serializer.serialize(value)
        for name, value in clean_item.items()
    }


def transact_authenticated_resume_write(owner_email, operation):

    try:
        dynamodb.meta.client.transact_write_items(
            TransactItems=[
                {
                    "ConditionCheck": {
                        "TableName": users_table.name,
                        "Key": {
                            "email": dynamodb_serializer.serialize(owner_email)
                        },
                        "ConditionExpression": (
                            "attribute_not_exists(#accountStatus) "
                            "OR #accountStatus = :active"
                        ),
                        "ExpressionAttributeNames": {
                            "#accountStatus": "accountStatus"
                        },
                        "ExpressionAttributeValues": {
                            ":active": {"S": "active"}
                        }
                    }
                },
                operation
            ]
        )
    except dynamodb.meta.client.exceptions.TransactionCanceledException as e:
        print("TransactionCanceledException reasons:", e.response.get("CancellationReasons"))
        raise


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


def authenticate_session(headers, allow_deleting=False):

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
        account_status = user.get("accountStatus")
        if account_status not in (None, "active") and not (
            allow_deleting and account_status == "deleting"
        ):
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


def is_valid_registration_email(email):

    try:
        address = Address(addr_spec=email)
    except (HeaderParseError, TypeError, ValueError):
        return False

    return "." in address.domain


# ==========================================
# USER REGISTRATION
# ==========================================

def register_user(data):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "All fields are required"
        })

    raw_email = data.get("email")
    raw_name = data.get("name")
    password = data.get("password")
    raw_account_type = data.get("accountType")
    raw_contact_number = data.get("contactNumber")

    if not isinstance(raw_email, str) or not isinstance(raw_name, str) or not isinstance(password, str):
        return json_response(400, {
            "message": "All fields are required"
        })

    email = raw_email.strip().lower()
    name = raw_name.strip()

    if not email or not name or not password:
        return json_response(400, {
            "message": "All fields are required"
        })

    if re.fullmatch(r"[A-Za-z]+(?: +[A-Za-z]+)*", name) is None:
        return json_response(400, {
            "message": "Name must contain English letters and spaces only"
        })

    if not is_valid_registration_email(email):
        return json_response(400, {
            "message": "Enter a valid email address"
        })

    if len(password) < 8:
        return json_response(400, {
            "message": "Password must contain at least 8 characters"
        })

    account_type = raw_account_type.strip().lower() if isinstance(raw_account_type, str) else ""
    if account_type and account_type not in ("student", "working_professional"):
        return json_response(400, {
            "message": "Choose a valid account type"
        })

    contact_number = raw_contact_number.strip() if isinstance(raw_contact_number, str) else ""
    if contact_number and re.fullmatch(r"[+\d][\d\s()-]{6,19}", contact_number) is None:
        return json_response(400, {
            "message": "Enter a valid contact number"
        })

    salt = secrets.token_bytes(16)
    password_hash = hash_password(password, salt)

    user_item = {
        "email": email,
        "name": name,
        "passwordHash": password_hash,
        "salt": salt.hex(),
        "passwordIterations": HASH_ITERATIONS
    }
    if account_type:
        user_item["accountType"] = account_type
    if contact_number:
        user_item["contactNumber"] = contact_number

    try:

        users_table.put_item(
            Item=user_item,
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

        if not verify_password(user, password):

            return json_response(401, {
                "message": "Invalid email or password"
            })

        if user.get("accountStatus") not in (None, "active"):
            return json_response(401, {
                "message": "Invalid email or password"
            })

        return json_response(200, {
            "message": "Login successful",
            "email": user["email"],
            "name": user["name"],
            "accountType": user.get("accountType", ""),
            "contactNumber": user.get("contactNumber", ""),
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


def get_account_profile(headers):

    try:
        email = authenticate_session(headers, allow_deleting=True)
    except Exception:
        print("Account profile authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        user = users_table.get_item(
            Key={"email": email},
            ConsistentRead=True
        ).get("Item")
        if not user:
            return json_response(401, {
                "message": "A valid login session is required"
            })

        profile = {
            "name": user.get("name", ""),
            "email": user.get("email", email)
        }
        if user.get("accountType"):
            profile["accountType"] = user.get("accountType", "")
        if user.get("contactNumber"):
            profile["contactNumber"] = user.get("contactNumber", "")

        return json_response(200, {
            "profile": profile,
            "deletionPending": user.get("accountStatus") == "deleting"
        })
    except Exception:
        print("Account profile retrieval failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to retrieve your account information"
        })


def update_account_profile(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Profile update must be an object"
        })

    raw_name = data.get("name")
    if not isinstance(raw_name, str):
        return json_response(400, {
            "message": "A valid full name is required"
        })
    name = raw_name.strip()
    if len(name) > 120 or re.fullmatch(r"[A-Za-z]+(?: +[A-Za-z]+)*", name) is None:
        return json_response(400, {
            "message": "Name must contain English letters and spaces only"
        })

    raw_account_type = data.get("accountType")
    has_account_type = "accountType" in data
    account_type = ""
    if has_account_type:
        if raw_account_type is None:
            account_type = ""
        elif isinstance(raw_account_type, str):
            account_type = raw_account_type.strip().lower()
            if account_type and account_type not in ("student", "working_professional"):
                return json_response(400, {
                    "message": "Choose a valid account type"
                })
        else:
            return json_response(400, {
                "message": "Choose a valid account type"
            })

    raw_contact_number = data.get("contactNumber")
    has_contact_number = "contactNumber" in data
    contact_number = ""
    if has_contact_number:
        if raw_contact_number is None:
            contact_number = ""
        elif isinstance(raw_contact_number, str):
            contact_number = raw_contact_number.strip()
            if contact_number and re.fullmatch(r"[+\d][\d\s()-]{6,19}", contact_number) is None:
                return json_response(400, {
                    "message": "Enter a valid contact number"
                })
        else:
            return json_response(400, {
                "message": "Enter a valid contact number"
            })

    raw_email = data.get("newEmail")
    has_new_email = isinstance(raw_email, str) and bool(raw_email.strip())
    requested_email = raw_email.strip().lower() if has_new_email else ""
    if has_new_email and not is_valid_registration_email(requested_email):
        return json_response(400, {
            "message": "Enter a valid email address"
        })

    try:
        email = authenticate_session(headers)
    except Exception:
        print("Account profile authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    if has_new_email and requested_email != email:
        try:
            existing_user = users_table.get_item(
                Key={"email": email},
                ConsistentRead=True
            ).get("Item")
            if not existing_user:
                return json_response(401, {
                    "message": "A valid login session is required"
                })
            if existing_user.get("accountStatus") not in (None, "active"):
                return json_response(409, {
                    "message": "Your account is being deleted and can no longer be updated"
                })

            new_user_item = dict(existing_user)
            new_user_item["email"] = requested_email
            new_user_item["name"] = name
            if has_account_type:
                new_user_item["accountType"] = account_type
            if has_contact_number:
                new_user_item["contactNumber"] = contact_number

            users_table.put_item(
                Item=new_user_item,
                ConditionExpression="attribute_not_exists(email)"
            )
            users_table.delete_item(Key={"email": email})

            profile = {
                "name": name,
                "email": requested_email
            }
            if new_user_item.get("accountType"):
                profile["accountType"] = new_user_item["accountType"]
            if new_user_item.get("contactNumber"):
                profile["contactNumber"] = new_user_item["contactNumber"]

            return json_response(200, {
                "message": "Profile updated successfully",
                "profile": profile,
                "sessionToken": create_session_token(
                    requested_email,
                    existing_user["passwordHash"]
                )
            })
        except users_table.meta.client.exceptions.ConditionalCheckFailedException:
            return json_response(409, {
                "message": "Email already registered"
            })
        except Exception:
            print("Account email update failed")
            traceback.print_exc()
            return json_response(500, {
                "message": "Unable to update your account information"
            })

    try:
        update_parts = ["#name = :name"]
        expr_names = {"#name": "name"}
        expr_values = {":name": name}
        if has_account_type:
            update_parts.append("accountType = :accountType")
            expr_values[":accountType"] = account_type
        if has_contact_number:
            update_parts.append("contactNumber = :contactNumber")
            expr_values[":contactNumber"] = contact_number

        users_table.update_item(
            Key={"email": email},
            UpdateExpression="SET " + ", ".join(update_parts),
            ConditionExpression=(
                Attr("accountStatus").not_exists()
                | Attr("accountStatus").eq("active")
            ),
            ExpressionAttributeNames=expr_names,
            ExpressionAttributeValues=expr_values
        )
        profile = {
            "name": name,
            "email": email
        }
        if has_account_type:
            profile["accountType"] = account_type
        if has_contact_number:
            profile["contactNumber"] = contact_number

        return json_response(200, {
            "message": "Profile updated successfully",
            "profile": profile
        })
    except users_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(409, {
            "message": "Your account is being deleted and can no longer be updated"
        })
    except Exception:
        print("Account profile update failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to update your account information"
        })


def change_account_password(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Password update must be an object"
        })

    current_password = data.get("currentPassword")
    new_password = data.get("newPassword")
    confirm_password = data.get("confirmPassword")
    if (
        not isinstance(current_password, str)
        or not current_password
        or not isinstance(new_password, str)
        or not isinstance(confirm_password, str)
    ):
        return json_response(400, {
            "message": "Current password and new password fields are required"
        })

    if new_password != confirm_password:
        return json_response(400, {
            "message": "New password and confirmation do not match"
        })

    if len(new_password) < 8:
        return json_response(400, {
            "message": "New password must contain at least 8 characters"
        })

    try:
        email = authenticate_session(headers)
    except Exception:
        print("Password update authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        user = users_table.get_item(
            Key={"email": email},
            ConsistentRead=True
        ).get("Item")
        if not user or not verify_password(user, current_password):
            return json_response(401, {
                "message": "Current password is incorrect"
            })

        new_salt = secrets.token_bytes(16)
        new_password_hash = hash_password(new_password, new_salt)
        users_table.update_item(
            Key={"email": email},
            UpdateExpression=(
                "SET passwordHash = :passwordHash, "
                "salt = :salt, passwordIterations = :iterations"
            ),
            ConditionExpression=(
                Attr("passwordHash").eq(user["passwordHash"])
                & (
                    Attr("accountStatus").not_exists()
                    | Attr("accountStatus").eq("active")
                )
            ),
            ExpressionAttributeValues={
                ":passwordHash": new_password_hash,
                ":salt": new_salt.hex(),
                ":iterations": HASH_ITERATIONS
            }
        )

        return json_response(200, {
            "message": "Password updated successfully",
            "sessionToken": create_session_token(email, new_password_hash)
        })
    except users_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(409, {
            "message": "Your account changed while the password was being updated. Please retry."
        })
    except Exception:
        print("Account password update failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to update your password"
        })


def iter_account_resumes(owner_email):

    last_evaluated_key = None
    while True:
        scan_arguments = {
            "FilterExpression": Attr("ownerEmail").eq(owner_email),
            "ConsistentRead": True
        }
        if last_evaluated_key:
            scan_arguments["ExclusiveStartKey"] = last_evaluated_key

        response = resumes_table.scan(**scan_arguments)
        for resume in response.get("Items", []):
            if (
                isinstance(resume, dict)
                and isinstance(resume.get("ownerEmail"), str)
                and resume["ownerEmail"].strip().lower() == owner_email
            ):
                yield resume

        last_evaluated_key = response.get("LastEvaluatedKey")
        if not last_evaluated_key:
            break


def delete_account_feedback(owner_email):

    last_evaluated_key = None
    while True:
        scan_arguments = {
            "FilterExpression": Attr("userEmail").eq(owner_email),
            "ConsistentRead": True
        }
        if last_evaluated_key:
            scan_arguments["ExclusiveStartKey"] = last_evaluated_key

        response = feedback_table.scan(**scan_arguments)
        for feedback in response.get("Items", []):
            if feedback.get("userEmail") != owner_email:
                continue
            feedback_id = feedback.get("feedbackId")
            if not isinstance(feedback_id, str) or not feedback_id:
                raise ValueError("Stored feedback has no valid key")
            feedback_table.delete_item(
                Key={"feedbackId": feedback_id},
                ConditionExpression=Attr("userEmail").eq(owner_email)
            )

        last_evaluated_key = response.get("LastEvaluatedKey")
        if not last_evaluated_key:
            break


def delete_account(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Account deletion request must be an object"
        })

    current_password = data.get("currentPassword")
    confirmation = data.get("confirmation")
    if not isinstance(current_password, str) or not current_password:
        return json_response(400, {
            "message": "Current password is required"
        })
    if confirmation != "DELETE":
        return json_response(400, {
            "message": "Type DELETE to confirm account deletion"
        })

    try:
        email = authenticate_session(headers, allow_deleting=True)
    except Exception:
        print("Account deletion authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        user = users_table.get_item(
            Key={"email": email},
            ConsistentRead=True
        ).get("Item")
        if not user or not verify_password(user, current_password):
            return json_response(401, {
                "message": "Current password is incorrect"
            })

        users_table.update_item(
            Key={"email": email},
            UpdateExpression="SET accountStatus = :deleting",
            ConditionExpression=(
                Attr("passwordHash").eq(user["passwordHash"])
                & (
                    Attr("accountStatus").not_exists()
                    | Attr("accountStatus").eq("active")
                    | Attr("accountStatus").eq("deleting")
                )
            ),
            ExpressionAttributeValues={
                ":deleting": "deleting"
            }
        )

        for resume in iter_account_resumes(email):
            resume_id = resume.get("resumeId")
            if not isinstance(resume_id, str) or not resume_id:
                raise ValueError("Owned resume has no valid key")
            if resume.get("isPublic") is True:
                resumes_table.update_item(
                    Key={"resumeId": resume_id},
                    UpdateExpression="SET isPublic = :private",
                    ConditionExpression=Attr("ownerEmail").eq(email),
                    ExpressionAttributeValues={
                        ":private": False
                    }
                )

        delete_account_feedback(email)

        for resume in iter_account_resumes(email):
            resume_id = resume.get("resumeId")
            if not isinstance(resume_id, str) or not resume_id:
                raise ValueError("Owned resume has no valid key")
            resumes_table.delete_item(
                Key={"resumeId": resume_id},
                ConditionExpression=Attr("ownerEmail").eq(email)
            )

        users_table.delete_item(
            Key={"email": email},
            ConditionExpression=(
                Attr("passwordHash").eq(user["passwordHash"])
                & Attr("accountStatus").eq("deleting")
            )
        )

        return json_response(200, {
            "message": "Account deleted successfully"
        })
    except users_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(409, {
            "message": "Account data changed during deletion. Retry the deletion to finish cleanup."
        })
    except Exception:
        print("Account deletion cleanup failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Account deletion did not finish. Retry the deletion to complete cleanup."
        })


# ==========================================
# CREATE RESUME
# ==========================================

def create_resume(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Resume request must be an object"
        })

    try:
        owner_email = authenticate_session(headers)
    except Exception as e:
        print("Resume creation authentication error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not owner_email:
        return json_response(401, {
            "message": "Log in to save your resume"
        })

    title = data.get("title")
    content = data.get("content", {})
    is_public = data.get("isPublic", False)

    if not isinstance(title, str) or not title.strip():
        return json_response(400, {
            "message": "A resume title is required"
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
        "experience",
        "skills",
        "projects",
        "education",
        "certifications",
        "achievements",
        "languages",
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
            "title": title.strip(),
            "content": content,
            "isPublic": is_public,
            "views": 0,
            "createdAt": current_time,
            "updatedAt": current_time
        }

        for field in ("owner", "role"):
            if field in data:
                item[field] = data[field]

        item = sanitize_for_dynamodb(item)

        transact_authenticated_resume_write(
            owner_email,
            {
                "Put": {
                    "TableName": resumes_table.name,
                    "Item": serialize_dynamodb_item(item),
                    "ConditionExpression": "attribute_not_exists(#resumeId)",
                    "ExpressionAttributeNames": {
                        "#resumeId": "resumeId"
                    }
                }
            }
        )

        return json_response(201, {
            "message": "Resume created successfully",
            "resumeId": resume_id,
            "resume": resume_without_private_fields(item)
        })

    except dynamodb.meta.client.exceptions.TransactionCanceledException:
        return json_response(409, {
            "message": "Resume could not be saved because the account status changed. Please retry."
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

def get_my_resumes(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Resume request must be an object"
        })

    try:
        owner_email = authenticate_session(headers)
    except Exception as e:
        print("Get resumes authentication error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not owner_email:
        return json_response(401, {
            "message": "Log in to view your resumes"
        })

    requested_owner_email = data.get("ownerEmail")
    if not isinstance(requested_owner_email, str) or not requested_owner_email.strip():
        return json_response(400, {
            "message": "Owner email is required"
        })

    if requested_owner_email.strip().lower() != owner_email:
        return json_response(403, {
            "message": "Owner email does not match the authenticated user"
        })

    try:

        response = resumes_table.scan(
            FilterExpression=Attr("ownerEmail").eq(owner_email),
            ConsistentRead=True
        )

        items = response.get("Items", [])

        while "LastEvaluatedKey" in response:

            response = resumes_table.scan(
                FilterExpression=Attr("ownerEmail").eq(owner_email),
                ExclusiveStartKey=response["LastEvaluatedKey"],
                ConsistentRead=True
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

def update_resume(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Resume update must be an object"
        })

    raw_resume_id = data.get("resumeId")
    if not isinstance(raw_resume_id, str) or not raw_resume_id.strip():
        return json_response(400, {
            "message": "A valid resume ID is required"
        })
    resume_id = raw_resume_id.strip()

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
        owner_email = authenticate_session(headers)
    except Exception:
        print("Resume update authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not owner_email:
        return json_response(401, {
            "message": "A valid login session is required"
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

        expression_names["#ownerEmail"] = "ownerEmail"
        transact_authenticated_resume_write(
            owner_email,
            {
                "Update": {
                    "TableName": resumes_table.name,
                    "Key": serialize_dynamodb_item({"resumeId": resume_id}),
                    "UpdateExpression": "SET " + ", ".join(update_parts),
                    "ConditionExpression": "#ownerEmail = :ownerEmail",
                    "ExpressionAttributeNames": expression_names,
                    "ExpressionAttributeValues": serialize_dynamodb_item({
                        **expression_values,
                        ":ownerEmail": owner_email
                    })
                }
            }
        )

        return json_response(200, {
            "message": "Resume updated successfully"
        })

    except dynamodb.meta.client.exceptions.TransactionCanceledException:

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

def delete_resume(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "A valid resume ID is required"
        })

    raw_resume_id = data.get("resumeId")
    if not isinstance(raw_resume_id, str):
        return json_response(400, {
            "message": "A valid resume ID is required"
        })

    resume_id = raw_resume_id.strip()
    if not resume_id or len(resume_id) > 256:
        return json_response(400, {
            "message": "A valid resume ID is required"
        })

    try:
        owner_email = authenticate_session(headers)
    except Exception as e:
        print("Resume deletion authentication error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not owner_email:
        return json_response(401, {
            "message": "Log in to delete this resume"
        })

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

        stored_owner = resume.get("ownerEmail")
        if (
            not isinstance(stored_owner, str)
            or stored_owner.strip().lower() != owner_email
        ):
            return json_response(403, {
                "message": "You do not own this resume"
            })

        resumes_table.delete_item(
            Key={"resumeId": resume_id},
            ConditionExpression=Attr("ownerEmail").eq(stored_owner)
        )

        return json_response(200, {
            "message": "Resume deleted successfully"
        })

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:
        try:
            latest = resumes_table.get_item(
                Key={"resumeId": resume_id},
                ConsistentRead=True
            ).get("Item")
        except Exception as e:
            print("Resume deletion recheck error:", str(e))
            traceback.print_exc()
            return json_response(500, {
                "message": "Resume deletion failed"
            })

        if not latest:
            return json_response(404, {
                "message": "Resume not found"
            })

        latest_owner = latest.get("ownerEmail")
        if (
            not isinstance(latest_owner, str)
            or latest_owner.strip().lower() != owner_email
        ):
            return json_response(403, {
                "message": "You do not own this resume"
            })

        return json_response(500, {
            "message": "Resume deletion failed. Please try again."
        })

    except Exception as e:
        print("Delete resume error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Resume deletion failed"
        })


# ==========================================
# SET RESUME PUBLIC / PRIVATE
# ==========================================

def set_resume_visibility(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Visibility update must be an object"
        })

    raw_resume_id = data.get("resumeId")
    if not isinstance(raw_resume_id, str) or not raw_resume_id.strip():
        return json_response(400, {
            "message": "A valid resume ID is required"
        })
    resume_id = raw_resume_id.strip()
    is_public = data.get("isPublic")

    if not isinstance(is_public, bool):
        return json_response(400, {
            "message": "isPublic must be true or false"
        })

    try:
        owner_email = authenticate_session(headers)
    except Exception:
        print("Resume visibility authentication failed")
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not owner_email:
        return json_response(401, {
            "message": "A valid login session is required"
        })

    try:
        transact_authenticated_resume_write(
            owner_email,
            {
                "Update": {
                    "TableName": resumes_table.name,
                    "Key": serialize_dynamodb_item({"resumeId": resume_id}),
                    "UpdateExpression": (
                        "SET isPublic = :visibility, updatedAt = :updatedAt"
                    ),
                    "ConditionExpression": "#ownerEmail = :ownerEmail",
                    "ExpressionAttributeNames": {
                        "#ownerEmail": "ownerEmail"
                    },
                    "ExpressionAttributeValues": serialize_dynamodb_item({
                        ":visibility": is_public,
                        ":updatedAt": datetime.now(timezone.utc).isoformat(),
                        ":ownerEmail": owner_email
                    })
                }
            }
        )

        return json_response(200, {
            "message": "Resume visibility updated"
        })

    except dynamodb.meta.client.exceptions.TransactionCanceledException:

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

        owner_is_active = {}
        visible_items = []
        for item in items:
            owner_email = item.get("ownerEmail")
            if not isinstance(owner_email, str) or not owner_email.strip():
                continue
            owner_email = owner_email.strip().lower()
            if owner_email not in owner_is_active:
                owner = users_table.get_item(
                    Key={"email": owner_email},
                    ConsistentRead=True
                ).get("Item")
                owner_is_active[owner_email] = bool(
                    owner and owner.get("accountStatus") in (None, "active")
                )
            if owner_is_active[owner_email]:
                visible_items.append(item)

        return json_response(200, {
            "message": "Public resumes retrieved successfully",
            "count": len(visible_items),
            "resumes": [
                resume_without_private_fields(item)
                for item in visible_items
            ]
        })

    except Exception as e:

        print("Public resumes error:", str(e))
        traceback.print_exc()

        return json_response(500, {
            "message": "Unable to retrieve public resumes",
            "error": str(e)
        })


def submit_platform_feedback(data, headers):

    if not isinstance(data, dict):
        return json_response(400, {
            "message": "Feedback submission must be an object"
        })

    try:
        email = authenticate_session(headers)
    except Exception as e:
        print("Platform feedback authentication error:", str(e))
        return json_response(500, {
            "message": "Unable to verify your account"
        })

    if not email:
        return json_response(401, {
            "message": "Log in to submit feedback"
        })

    raw_name = data.get("name")
    raw_email = data.get("email")
    category = data.get("category")
    rating = data.get("rating")
    message = data.get("message")

    if not isinstance(raw_name, str) or not isinstance(raw_email, str):
        return json_response(400, {
            "message": "Full name and email address are required"
        })

    name = sanitize_feedback_text(raw_name)
    submitted_email = raw_email.strip()
    if (
        not name
        or len(name) > MAX_FEEDBACK_NAME_LENGTH
        or "\n" in name
        or "\t" in name
    ):
        return json_response(400, {
            "message": "Name must contain 1 to 80 characters"
        })

    if (
        not submitted_email
        or len(submitted_email) > MAX_FEEDBACK_EMAIL_LENGTH
        or not is_valid_registration_email(submitted_email)
    ):
        return json_response(400, {
            "message": "Enter a valid contact email address"
        })

    if not isinstance(category, str) or category.strip() not in PLATFORM_FEEDBACK_CATEGORIES:
        return json_response(400, {
            "message": "Choose a valid feedback category"
        })

    if type(rating) is not int or not 1 <= rating <= 5:
        return json_response(400, {
            "message": "Rating must be a whole number from 1 to 5"
        })

    if not isinstance(message, str):
        return json_response(400, {
            "message": "Feedback message is required"
        })
    message = sanitize_feedback_text(message)
    if not message or len(message) > MAX_FEEDBACK_COMMENT_LENGTH:
        return json_response(400, {
            "message": "Feedback must contain 1 to 2000 characters"
        })

    submitted_at = datetime.now(timezone.utc).isoformat()
    feedback_id = str(uuid.uuid4())
    entry = {
        "feedbackId": feedback_id,
        "userEmail": email,
        "submittedName": name,
        "submittedEmail": submitted_email,
        "category": category.strip(),
        "rating": rating,
        "message": message,
        "submittedAt": submitted_at
    }

    try:
        feedback_table.put_item(
            Item=entry,
            ConditionExpression="attribute_not_exists(feedbackId)"
        )

        return json_response(201, {
            "message": "Feedback submitted successfully",
            "feedbackId": feedback_id,
            "submittedAt": submitted_at
        })

    except feedback_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(409, {
            "message": "Feedback could not be saved. Please try again"
        })
    except Exception as e:
        print("Platform feedback submission error:", str(e))
        traceback.print_exc()
        return json_response(500, {
            "message": "Unable to submit feedback"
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
            ConditionExpression=Attr("isPublic").eq(True),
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

    except resumes_table.meta.client.exceptions.ConditionalCheckFailedException:
        return json_response(404, {
            "message": "Resume is no longer available"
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
            ("GET", "/account/profile"): lambda: get_account_profile(
                event.get("headers") or {}
            ),
            ("PUT", "/account/profile"): lambda: update_account_profile(
                data,
                event.get("headers") or {}
            ),
            ("PUT", "/account/password"): lambda: change_account_password(
                data,
                event.get("headers") or {}
            ),
            ("DELETE", "/account"): lambda: delete_account(
                data,
                event.get("headers") or {}
            ),
            ("POST", "/resumes"): lambda: create_resume(
                data,
                event.get("headers") or {}
            ),
            ("GET", "/resumes/my"): lambda: get_my_resumes(
                data,
                event.get("headers") or {}
            ),
            ("PUT", "/resumes/update"): lambda: update_resume(
                data,
                event.get("headers") or {}
            ),
            ("DELETE", "/resumes/delete"): lambda: delete_resume(
                data,
                event.get("headers") or {}
            ),
            ("PUT", "/resumes/visibility"): lambda: set_resume_visibility(
                data,
                event.get("headers") or {}
            ),
            ("GET", "/resumes/public"): lambda: get_public_resumes(),
            ("POST", "/resumes/feedback"): lambda: (
                submit_platform_feedback(data, event.get("headers") or {})
                if isinstance(data, dict) and data.get("feedbackType") == "platform"
                else submit_resume_feedback(data)
            ),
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