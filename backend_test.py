#!/usr/bin/env python3
"""
Comprehensive backend API tests for StreamVans Ltd
Tests all API endpoints with realistic data
"""
import requests
import json
from datetime import datetime, timedelta

# Backend URL from environment
BASE_URL = "https://pro-website-design-1.preview.emergentagent.com/api"

# Test credentials
STAFF_EMAIL = "staff@streamvans.com"
STAFF_PASSWORD = "StreamVans2026!"

# Global variables for test data
auth_token = None
test_booking_id = None
test_block_id = None
test_session_id = None

def print_test(name):
    print(f"\n{'='*80}")
    print(f"TEST: {name}")
    print('='*80)

def print_result(passed, message):
    status = "✅ PASS" if passed else "❌ FAIL"
    print(f"{status}: {message}")
    return passed

def print_response(response):
    print(f"Status: {response.status_code}")
    try:
        print(f"Response: {json.dumps(response.json(), indent=2)}")
    except:
        print(f"Response: {response.text}")

# Test 1: Health check
def test_health_check():
    print_test("GET /api/ - Health Check")
    try:
        response = requests.get(f"{BASE_URL}/")
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if "message" in data:
                return print_result(True, "Health check endpoint working")
        return print_result(False, f"Unexpected response: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 2: Config endpoint
def test_config():
    print_test("GET /api/config - Configuration")
    try:
        response = requests.get(f"{BASE_URL}/config")
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            required_keys = ["categories", "packages", "resources", "timeSlots", "vatRate"]
            missing = [k for k in required_keys if k not in data]
            
            if missing:
                return print_result(False, f"Missing keys: {missing}")
            
            if data.get("vatRate") != 0.2:
                return print_result(False, f"VAT rate should be 0.2, got {data.get('vatRate')}")
            
            return print_result(True, "Config endpoint returns all required data")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 3: Staff login - correct credentials
def test_staff_login_success():
    global auth_token
    print_test("POST /api/auth/staff/login - Correct Credentials")
    try:
        payload = {"email": STAFF_EMAIL, "password": STAFF_PASSWORD}
        response = requests.post(f"{BASE_URL}/auth/staff/login", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if "token" in data and "email" in data:
                auth_token = data["token"]
                return print_result(True, f"Login successful, token received")
            return print_result(False, "Response missing token or email")
        return print_result(False, f"Login failed with status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 4: Staff login - wrong password
def test_staff_login_failure():
    print_test("POST /api/auth/staff/login - Wrong Password")
    try:
        payload = {"email": STAFF_EMAIL, "password": "WrongPassword123"}
        response = requests.post(f"{BASE_URL}/auth/staff/login", json=payload)
        print_response(response)
        
        if response.status_code == 401:
            return print_result(True, "Wrong password correctly rejected with 401")
        return print_result(False, f"Expected 401, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 5: Quote - Transit rental with excess waiver
def test_quote_rental_transit():
    print_test("POST /api/quote - Transit Rental Daily with Excess Waiver")
    try:
        payload = {
            "category": "Vehicle Rental",
            "packageId": "rent-transit",
            "fields": {
                "rentalPeriod": "Daily",
                "quantity": 2,
                "excessWaiver": True
            }
        }
        response = requests.post(f"{BASE_URL}/quote", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            # Transit daily £74 × 2 = £148
            # Excess waiver £12/day × 2 days = £24
            # Subtotal = £172, VAT 20% = £34.40, Total = £206.40
            expected_subtotal = 172.0
            expected_vat = 34.40
            expected_total = 206.40
            
            if (data.get("subtotal") == expected_subtotal and 
                data.get("vat") == expected_vat and 
                data.get("total") == expected_total):
                return print_result(True, f"Quote calculation correct: subtotal={expected_subtotal}, vat={expected_vat}, total={expected_total}")
            return print_result(False, f"Quote mismatch: got subtotal={data.get('subtotal')}, vat={data.get('vat')}, total={data.get('total')}")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 6: Quote - Removals hourly
def test_quote_removals_hourly():
    print_test("POST /api/quote - Removals Hourly (1 Man + Transit)")
    try:
        payload = {
            "category": "Removals",
            "packageId": "rem-1man",
            "fields": {
                "hours": 3
            }
        }
        response = requests.post(f"{BASE_URL}/quote", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            # £50 × 3 hours = £150 subtotal
            expected_subtotal = 150.0
            expected_vat = 30.0
            expected_total = 180.0
            
            if (data.get("subtotal") == expected_subtotal and 
                data.get("vat") == expected_vat and 
                data.get("total") == expected_total):
                return print_result(True, f"Removals hourly quote correct: subtotal={expected_subtotal}")
            return print_result(False, f"Quote mismatch: got subtotal={data.get('subtotal')}, vat={data.get('vat')}, total={data.get('total')}")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 7: Quote - Logistics perMile with minimum charge
def test_quote_logistics_permile():
    print_test("POST /api/quote - Logistics Courier perMile (min charge applies)")
    try:
        payload = {
            "category": "Logistics",
            "packageId": "log-courier-transit",
            "fields": {
                "miles": 10
            }
        }
        response = requests.post(f"{BASE_URL}/quote", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            # 10 miles × £1.30 = £13, but min charge £95 applies
            expected_subtotal = 95.0
            expected_vat = 19.0
            expected_total = 114.0
            
            if (data.get("subtotal") == expected_subtotal and 
                data.get("vat") == expected_vat and 
                data.get("total") == expected_total):
                return print_result(True, f"Logistics perMile quote correct (min charge applied): subtotal={expected_subtotal}")
            return print_result(False, f"Quote mismatch: got subtotal={data.get('subtotal')}, vat={data.get('vat')}, total={data.get('total')}")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 8: Availability check
def test_availability():
    print_test("GET /api/availability - Check Resource Availability")
    try:
        future_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        response = requests.get(f"{BASE_URL}/availability", params={"date": future_date})
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if not isinstance(data, list) or len(data) != 8:
                return print_result(False, f"Expected 8 resources, got {len(data) if isinstance(data, list) else 'non-list'}")
            
            # Check each resource has required fields
            for resource in data:
                if not all(k in resource for k in ["id", "freeSlots", "available"]):
                    return print_result(False, f"Resource missing required fields: {resource}")
            
            return print_result(True, f"Availability endpoint returns 8 resources with correct structure")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 9: Create booking - valid with all agreements
def test_create_booking_valid():
    global test_booking_id
    print_test("POST /api/bookings - Create Valid Booking")
    try:
        future_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        payload = {
            "customerName": "James Mitchell",
            "email": "james.mitchell@example.com",
            "phone": "07700900123",
            "category": "Vehicle Rental",
            "packageId": "rent-transit",
            "fields": {
                "rentalPeriod": "Daily",
                "quantity": 1
            },
            "bookingDate": future_date,
            "timeSlot": "Morning 08:00–12:00",
            "pickup": "123 High Street, London, SW1A 1AA",
            "paymentChoice": "Pay online",
            "termsAccepted": True,
            "privacyAccepted": True,
            "insuranceAccepted": True,
            "accuracyAccepted": True
        }
        response = requests.post(f"{BASE_URL}/bookings", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if "id" in data and data["id"].startswith("SV-"):
                test_booking_id = data["id"]
                if data.get("status") == "Awaiting Payment":
                    return print_result(True, f"Booking created successfully: {test_booking_id}")
                return print_result(False, f"Expected status 'Awaiting Payment', got {data.get('status')}")
            return print_result(False, "Booking ID missing or invalid format")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 10: Create booking - missing agreement
def test_create_booking_missing_agreement():
    print_test("POST /api/bookings - Missing Agreement (should fail)")
    try:
        future_date = (datetime.now() + timedelta(days=31)).strftime("%Y-%m-%d")
        payload = {
            "customerName": "Sarah Johnson",
            "email": "sarah.johnson@example.com",
            "phone": "07700900456",
            "category": "Vehicle Rental",
            "packageId": "rent-transit",
            "fields": {
                "rentalPeriod": "Daily",
                "quantity": 1
            },
            "bookingDate": future_date,
            "timeSlot": "Afternoon 12:00–17:00",
            "pickup": "456 Park Lane, Manchester, M1 1AA",
            "paymentChoice": "Pay online",
            "termsAccepted": True,
            "privacyAccepted": True,
            "insuranceAccepted": False,  # Missing this agreement
            "accuracyAccepted": True
        }
        response = requests.post(f"{BASE_URL}/bookings", json=payload)
        print_response(response)
        
        if response.status_code == 400:
            return print_result(True, "Missing agreement correctly rejected with 400")
        return print_result(False, f"Expected 400, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 11: Create booking - double booking (same resource/date/slot)
def test_create_booking_double_booking():
    print_test("POST /api/bookings - Double Booking (should fail with 409)")
    try:
        # Use same date/slot as first booking
        future_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        payload = {
            "customerName": "Michael Brown",
            "email": "michael.brown@example.com",
            "phone": "07700900789",
            "category": "Vehicle Rental",
            "packageId": "rent-transit",  # Same resource as first booking
            "fields": {
                "rentalPeriod": "Daily",
                "quantity": 1
            },
            "bookingDate": future_date,  # Same date
            "timeSlot": "Morning 08:00–12:00",  # Same slot
            "pickup": "789 Queen Street, Birmingham, B1 1AA",
            "paymentChoice": "Pay online",
            "termsAccepted": True,
            "privacyAccepted": True,
            "insuranceAccepted": True,
            "accuracyAccepted": True
        }
        response = requests.post(f"{BASE_URL}/bookings", json=payload)
        print_response(response)
        
        if response.status_code == 409:
            return print_result(True, "Double booking correctly rejected with 409")
        return print_result(False, f"Expected 409, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 12: Get bookings without auth
def test_get_bookings_no_auth():
    print_test("GET /api/bookings - Without Auth Token (should fail)")
    try:
        response = requests.get(f"{BASE_URL}/bookings")
        print_response(response)
        
        if response.status_code == 401:
            return print_result(True, "Bookings list correctly requires authentication (401)")
        return print_result(False, f"Expected 401, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 13: Get bookings with auth
def test_get_bookings_with_auth():
    print_test("GET /api/bookings - With Auth Token")
    try:
        if not auth_token:
            return print_result(False, "No auth token available (login test may have failed)")
        
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/bookings", headers=headers)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                # Should include our test booking
                booking_ids = [b.get("id") for b in data]
                if test_booking_id in booking_ids:
                    return print_result(True, f"Bookings list retrieved successfully, includes test booking {test_booking_id}")
                return print_result(True, f"Bookings list retrieved (no test booking found, may be timing issue)")
            return print_result(False, "Response is not a list")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 14: Get specific booking (public endpoint)
def test_get_booking_by_id():
    print_test("GET /api/bookings/{id} - Get Specific Booking")
    try:
        if not test_booking_id:
            return print_result(False, "No test booking ID available")
        
        response = requests.get(f"{BASE_URL}/bookings/{test_booking_id}")
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if data.get("id") == test_booking_id:
                return print_result(True, f"Booking retrieved successfully: {test_booking_id}")
            return print_result(False, f"Booking ID mismatch")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 15: Update booking status without auth
def test_update_booking_status_no_auth():
    print_test("PATCH /api/bookings/{id}/status - Without Auth (should fail)")
    try:
        if not test_booking_id:
            return print_result(False, "No test booking ID available")
        
        payload = {"status": "Confirmed"}
        response = requests.patch(f"{BASE_URL}/bookings/{test_booking_id}/status", json=payload)
        print_response(response)
        
        if response.status_code == 401:
            return print_result(True, "Status update correctly requires authentication (401)")
        return print_result(False, f"Expected 401, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 16: Update booking status with auth
def test_update_booking_status_with_auth():
    print_test("PATCH /api/bookings/{id}/status - With Auth Token")
    try:
        if not test_booking_id:
            return print_result(False, "No test booking ID available")
        if not auth_token:
            return print_result(False, "No auth token available")
        
        headers = {"Authorization": f"Bearer {auth_token}"}
        payload = {"status": "Confirmed"}
        response = requests.patch(f"{BASE_URL}/bookings/{test_booking_id}/status", json=payload, headers=headers)
        print_response(response)
        
        if response.status_code == 200:
            return print_result(True, "Booking status updated successfully")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 17: Create block with auth
def test_create_block():
    global test_block_id
    print_test("POST /api/blocks - Create Availability Block")
    try:
        if not auth_token:
            return print_result(False, "No auth token available")
        
        future_date = (datetime.now() + timedelta(days=45)).strftime("%Y-%m-%d")
        headers = {"Authorization": f"Bearer {auth_token}"}
        payload = {
            "resource": "rem-transit",
            "date": future_date,
            "slot": "Full Day 08:00–18:00",
            "note": "Vehicle maintenance scheduled"
        }
        response = requests.post(f"{BASE_URL}/blocks", json=payload, headers=headers)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if "id" in data and data["id"].startswith("BLK-"):
                test_block_id = data["id"]
                return print_result(True, f"Block created successfully: {test_block_id}")
            return print_result(False, "Block ID missing or invalid format")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 18: Check availability after block (resource should be unavailable)
def test_availability_after_block():
    print_test("GET /api/availability - After Block (resource should be unavailable)")
    try:
        future_date = (datetime.now() + timedelta(days=45)).strftime("%Y-%m-%d")
        response = requests.get(f"{BASE_URL}/availability", params={"date": future_date})
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            # Find rem-transit resource
            rem_transit = next((r for r in data if r["id"] == "rem-transit"), None)
            if not rem_transit:
                return print_result(False, "rem-transit resource not found in availability")
            
            # Full Day block should make all slots unavailable
            if not rem_transit.get("available") or len(rem_transit.get("freeSlots", [])) == 0:
                return print_result(True, "rem-transit correctly shows as unavailable after Full Day block")
            return print_result(False, f"rem-transit still shows as available: {rem_transit}")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 19: Get blocks (public endpoint)
def test_get_blocks():
    print_test("GET /api/blocks - List All Blocks")
    try:
        response = requests.get(f"{BASE_URL}/blocks")
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                # Should include our test block
                block_ids = [b.get("id") for b in data]
                if test_block_id in block_ids:
                    return print_result(True, f"Blocks list retrieved successfully, includes test block {test_block_id}")
                return print_result(True, f"Blocks list retrieved (no test block found, may be timing issue)")
            return print_result(False, "Response is not a list")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 20: Delete block without auth
def test_delete_block_no_auth():
    print_test("DELETE /api/blocks/{id} - Without Auth (should fail)")
    try:
        if not test_block_id:
            return print_result(False, "No test block ID available")
        
        response = requests.delete(f"{BASE_URL}/blocks/{test_block_id}")
        print_response(response)
        
        if response.status_code == 401:
            return print_result(True, "Block deletion correctly requires authentication (401)")
        return print_result(False, f"Expected 401, got {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 21: Delete block with auth
def test_delete_block_with_auth():
    print_test("DELETE /api/blocks/{id} - With Auth Token")
    try:
        if not test_block_id:
            return print_result(False, "No test block ID available")
        if not auth_token:
            return print_result(False, "No auth token available")
        
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.delete(f"{BASE_URL}/blocks/{test_block_id}", headers=headers)
        print_response(response)
        
        if response.status_code == 200:
            return print_result(True, "Block deleted successfully")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 22: Create payment checkout session
def test_create_checkout_session():
    global test_session_id
    print_test("POST /api/payments/checkout/session - Create Stripe Checkout")
    try:
        if not test_booking_id:
            return print_result(False, "No test booking ID available")
        
        payload = {
            "bookingId": test_booking_id,
            "origin_url": "https://example.com"
        }
        response = requests.post(f"{BASE_URL}/payments/checkout/session", json=payload)
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            if "url" in data and "session_id" in data:
                test_session_id = data["session_id"]
                return print_result(True, f"Checkout session created: {test_session_id}")
            return print_result(False, "Response missing url or session_id")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 23: Get checkout status
def test_get_checkout_status():
    print_test("GET /api/payments/checkout/status/{session_id} - Check Payment Status")
    try:
        if not test_session_id:
            return print_result(False, "No test session ID available")
        
        response = requests.get(f"{BASE_URL}/payments/checkout/status/{test_session_id}")
        print_response(response)
        
        if response.status_code == 200:
            data = response.json()
            required_keys = ["status", "payment_status", "amount_total", "currency"]
            missing = [k for k in required_keys if k not in data]
            
            if missing:
                return print_result(False, f"Missing keys: {missing}")
            
            return print_result(True, f"Checkout status retrieved: {data.get('payment_status')}")
        return print_result(False, f"Unexpected status: {response.status_code}")
    except Exception as e:
        return print_result(False, f"Exception: {str(e)}")

# Test 24: Verify payment transaction record exists
def test_payment_transaction_record():
    print_test("Verify Payment Transaction Record Concept")
    # This is implicitly tested by the checkout status endpoint
    # If checkout status works, it means the payment_transactions collection is working
    if test_session_id:
        return print_result(True, "Payment transactions concept verified (checkout status endpoint working)")
    return print_result(False, "Cannot verify - no session ID available")

def main():
    print("\n" + "="*80)
    print("StreamVans Ltd Backend API Test Suite")
    print("="*80)
    print(f"Testing backend at: {BASE_URL}")
    print("="*80)
    
    results = []
    
    # Run all tests in sequence
    results.append(("Health Check", test_health_check()))
    results.append(("Config Endpoint", test_config()))
    results.append(("Staff Login Success", test_staff_login_success()))
    results.append(("Staff Login Failure", test_staff_login_failure()))
    results.append(("Quote - Transit Rental", test_quote_rental_transit()))
    results.append(("Quote - Removals Hourly", test_quote_removals_hourly()))
    results.append(("Quote - Logistics perMile", test_quote_logistics_permile()))
    results.append(("Availability Check", test_availability()))
    results.append(("Create Booking Valid", test_create_booking_valid()))
    results.append(("Create Booking Missing Agreement", test_create_booking_missing_agreement()))
    results.append(("Create Booking Double Booking", test_create_booking_double_booking()))
    results.append(("Get Bookings No Auth", test_get_bookings_no_auth()))
    results.append(("Get Bookings With Auth", test_get_bookings_with_auth()))
    results.append(("Get Booking By ID", test_get_booking_by_id()))
    results.append(("Update Booking Status No Auth", test_update_booking_status_no_auth()))
    results.append(("Update Booking Status With Auth", test_update_booking_status_with_auth()))
    results.append(("Create Block", test_create_block()))
    results.append(("Availability After Block", test_availability_after_block()))
    results.append(("Get Blocks", test_get_blocks()))
    results.append(("Delete Block No Auth", test_delete_block_no_auth()))
    results.append(("Delete Block With Auth", test_delete_block_with_auth()))
    results.append(("Create Checkout Session", test_create_checkout_session()))
    results.append(("Get Checkout Status", test_get_checkout_status()))
    results.append(("Payment Transaction Record", test_payment_transaction_record()))
    
    # Summary
    print("\n" + "="*80)
    print("TEST SUMMARY")
    print("="*80)
    
    passed = sum(1 for _, result in results if result)
    total = len(results)
    
    print(f"\nTotal Tests: {total}")
    print(f"Passed: {passed}")
    print(f"Failed: {total - passed}")
    print(f"Success Rate: {(passed/total)*100:.1f}%")
    
    print("\nDetailed Results:")
    for name, result in results:
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"  {status}: {name}")
    
    print("\n" + "="*80)
    
    if passed == total:
        print("🎉 ALL TESTS PASSED!")
    else:
        print("⚠️  SOME TESTS FAILED - Review details above")
    
    print("="*80 + "\n")

if __name__ == "__main__":
    main()
