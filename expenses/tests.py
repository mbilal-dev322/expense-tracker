import datetime

from django.contrib.auth.models import User
from decimal import Decimal
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import Budget, Category, Expense


class BaseAPITest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="alice", password="secret123")
        self.other = User.objects.create_user(username="bob", password="secret123")
        self.token = Token.objects.get_or_create(user=self.user)[0]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")
        self.food = Category.objects.create(name="Food", owner=self.user)


class RegisterTests(APITestCase):
    def test_register_returns_token(self):
        res = self.client.post("/api/auth/register/", {"username": "carol", "password": "secret123"})
        self.assertEqual(res.status_code, 201)
        self.assertIn("token", res.data)
        self.assertTrue(User.objects.filter(username="carol").exists())

    def test_duplicate_username_rejected(self):
        User.objects.create_user(username="carol", password="secret123")
        res = self.client.post("/api/auth/register/", {"username": "carol", "password": "secret123"})
        self.assertEqual(res.status_code, 400)


class AuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="alice", password="secret123")

    def test_endpoints_require_auth(self):
        anon = self.client_class()
        res = anon.get("/api/expenses/")
        self.assertEqual(res.status_code, 401)

    def test_login_success_and_failure(self):
        ok = self.client.post("/api/auth/login/", {"username": "alice", "password": "secret123"})
        self.assertEqual(ok.status_code, 200)
        self.assertIn("token", ok.data)
        bad = self.client.post("/api/auth/login/", {"username": "alice", "password": "wrong"})
        self.assertEqual(bad.status_code, 400)


class ExpenseTests(BaseAPITest):
    def data(self, **over):
        d = {"title": "Lunch", "amount": "12.50", "date": datetime.date.today().isoformat()}
        d.update(over)
        return d

    def test_crud(self):
        created = self.client.post("/api/expenses/", self.data(), format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["owner"] if "owner" in created.data else None, None)
        eid = created.data["id"]
        updated = self.client.patch(f"/api/expenses/{eid}/", {"amount": "20.00"}, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["amount"], "20.00")
        deleted = self.client.delete(f"/api/expenses/{eid}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(Expense.objects.count(), 0)

    def test_invalid_amount_rejected(self):
        res = self.client.post("/api/expenses/", self.data(amount="0"), format="json")
        self.assertEqual(res.status_code, 400)

    def test_owner_isolation(self):
        e = Expense.objects.create(
            title="Bob expense", amount="5", date=datetime.date.today(), owner=self.other
        )
        res = self.client.get("/api/expenses/")
        self.assertEqual([row["id"] for row in res.data], [])
        res = self.client.get(f"/api/expenses/{e.id}/")
        self.assertEqual(res.status_code, 404)
        res = self.client.delete(f"/api/expenses/{e.id}/")
        self.assertEqual(res.status_code, 404)

    def test_category_isolation(self):
        bob_cat = Category.objects.create(name="BobCat", owner=self.other)
        # Alice cannot assign bob's category
        res = self.client.post(
            "/api/expenses/",
            {"title": "X", "amount": "1", "date": datetime.date.today().isoformat(),
             "category": bob_cat.id},
            format="json",
        )
        self.assertIn(res.status_code, (400, 404))


class SummaryTests(BaseAPITest):
    def test_summary_totals(self):
        Expense.objects.create(
            title="A", amount="10.00", date=datetime.date.today(), owner=self.user, category=self.food
        )
        Expense.objects.create(
            title="B", amount="2.50", date=datetime.date.today(), owner=self.user
        )
        res = self.client.get("/api/summary/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["total"], Decimal("12.50"))
        self.assertEqual(res.data["count"], 2)
        self.assertEqual(
            [c["name"] for c in res.data["by_category"]], ["Food", "Uncategorized"]
        )

    def test_summary_excludes_other_users(self):
        Expense.objects.create(
            title="Bob", amount="99.00", date=datetime.date.today(), owner=self.other
        )
        res = self.client.get("/api/summary/")
        self.assertEqual(res.data["total"], Decimal("0"))

    def test_summary_month_totals_and_trend(self):
        today = datetime.date.today()
        last_month_day = today.replace(day=1) - datetime.timedelta(days=1)
        Expense.objects.create(title="Now", amount="40.00", date=today, owner=self.user)
        Expense.objects.create(title="Then", amount="25.00", date=last_month_day, owner=self.user)
        Expense.objects.create(title="Old", amount="7.00", date=today.replace(year=today.year - 2), owner=self.user)
        res = self.client.get("/api/summary/")
        self.assertEqual(res.data["this_month"], Decimal("40.00"))
        self.assertEqual(res.data["last_month"], Decimal("25.00"))
        self.assertEqual(len(res.data["trend"]), 6)
        self.assertEqual(res.data["trend"][-1]["month"], today.strftime("%Y-%m"))
        self.assertEqual(res.data["trend"][-1]["total"], Decimal("40.00"))
        self.assertEqual(res.data["trend"][-2]["total"], Decimal("25.00"))

    def test_summary_date_range_filter(self):
        today = datetime.date.today()
        Expense.objects.create(title="Now", amount="40.00", date=today, owner=self.user, category=self.food)
        Expense.objects.create(title="Old", amount="15.00", date=today - datetime.timedelta(days=40), owner=self.user)
        start = (today - datetime.timedelta(days=7)).isoformat()
        res = self.client.get(f"/api/summary/?start={start}")
        self.assertEqual(res.data["total"], Decimal("40.00"))
        self.assertEqual(res.data["count"], 1)
        self.assertEqual([c["name"] for c in res.data["by_category"]], ["Food"])

    def test_summary_includes_budgets(self):
        today = datetime.date.today()
        budget = Budget.objects.create(
            owner=self.user, category=self.food, monthly_limit="100.00"
        )
        Expense.objects.create(title="Lunch", amount="120.00", date=today, owner=self.user, category=self.food)
        res = self.client.get("/api/summary/")
        self.assertEqual(len(res.data["budgets"]), 1)
        row = res.data["budgets"][0]
        self.assertEqual(row["id"], budget.id)
        self.assertEqual(row["spent"], Decimal("120.00"))
        self.assertEqual(row["remaining"], Decimal("-20.00"))
        self.assertTrue(row["over_budget"])


class ExpenseFilterTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.now = datetime.date.today()
        Expense.objects.create(title="Lunch", notes="pasta", amount="10", date=self.now, owner=self.user, category=self.food)
        Expense.objects.create(title="Taxi", notes="airport", amount="20", date=self.now - datetime.timedelta(days=10), owner=self.user)
        Expense.objects.create(title="Bob lunch", amount="30", date=self.now, owner=self.other)

    def titles(self, query):
        res = self.client.get(f"/api/expenses/{query}")
        self.assertEqual(res.status_code, 200)
        return sorted(row["title"] for row in res.data)

    def test_search_title_and_notes(self):
        self.assertEqual(self.titles("?search=lunch"), ["Lunch"])
        self.assertEqual(self.titles("?search=PASTA"), ["Lunch"])
        self.assertEqual(self.titles("?search=airp"), ["Taxi"])

    def test_date_range(self):
        start = (self.now - datetime.timedelta(days=5)).isoformat()
        self.assertEqual(self.titles(f"?start={start}"), ["Lunch"])
        end = (self.now - datetime.timedelta(days=5)).isoformat()
        self.assertEqual(self.titles(f"?end={end}"), ["Taxi"])

    def test_combined_category_filter(self):
        self.assertEqual(self.titles(f"?category={self.food.id}&search=airport"), [])
        self.assertEqual(self.titles(f"?category={self.food.id}&search=lunch"), ["Lunch"])


class BudgetTests(BaseAPITest):
    def test_budget_crud_and_spent(self):
        today = datetime.date.today()
        Expense.objects.create(title="Lunch", amount="30.00", date=today, owner=self.user, category=self.food)
        res = self.client.post(
            "/api/budgets/",
            {"category": self.food.id, "monthly_limit": "100.00"},
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        bid = res.data["id"]
        self.assertEqual(res.data["spent"], Decimal("30.00"))
        self.assertEqual(res.data["remaining"], Decimal("70.00"))
        self.assertFalse(res.data["over_budget"])
        res = self.client.patch(f"/api/budgets/{bid}/", {"monthly_limit": "20.00"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["over_budget"])
        self.assertEqual(res.data["remaining"], Decimal("-10.00"))
        self.assertEqual(self.client.delete(f"/api/budgets/{bid}/").status_code, 204)

    def test_overall_budget_spent(self):
        today = datetime.date.today()
        Expense.objects.create(title="A", amount="12.00", date=today, owner=self.user, category=self.food)
        Expense.objects.create(title="B", amount="8.00", date=today, owner=self.user)
        res = self.client.post("/api/budgets/", {"category": None, "monthly_limit": "50"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["spent"], Decimal("20.00"))

    def test_invalid_budget_rejected(self):
        res = self.client.post("/api/budgets/", {"category": None, "monthly_limit": "0"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/budgets/", {"category": None, "monthly_limit": "-5"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_duplicate_category_rejected(self):
        payload = {"category": self.food.id, "monthly_limit": "50"}
        self.assertEqual(self.client.post("/api/budgets/", payload, format="json").status_code, 201)
        res = self.client.post("/api/budgets/", payload, format="json")
        self.assertEqual(res.status_code, 400)

    def test_owner_isolation(self):
        bob_cat = Category.objects.create(name="BobCat", owner=self.other)
        res = self.client.post(
            "/api/budgets/", {"category": bob_cat.id, "monthly_limit": "50"}, format="json"
        )
        self.assertEqual(res.status_code, 400)
        budget = Budget.objects.create(owner=self.other, category=None, monthly_limit="50")
        self.assertEqual(self.client.get("/api/budgets/").data, [])
        self.assertEqual(self.client.get(f"/api/budgets/{budget.id}/").status_code, 404)


class ExportTests(BaseAPITest):
    def test_export_csv_only_own(self):
        today = datetime.date.today()
        Expense.objects.create(
            title="Lunch, cafe", amount="12.50", date=today, owner=self.user, category=self.food, notes="with tea"
        )
        Expense.objects.create(title="Bob", amount="9.00", date=today, owner=self.other)
        res = self.client.get("/api/expenses/export/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res["Content-Type"].startswith("text/csv"))
        self.assertIn("attachment", res["Content-Disposition"])
        body = res.content.decode()
        lines = body.strip().splitlines()
        self.assertEqual(lines[0], "Date,Title,Category,Amount,Notes")
        self.assertEqual(len(lines), 2)
        self.assertIn('"Lunch, cafe"', lines[1])
        self.assertIn("Food", lines[1])
        self.assertIn("12.50", lines[1])
        self.assertNotIn("Bob", body)

    def test_export_requires_auth(self):
        anon = self.client_class()
        self.assertEqual(anon.get("/api/expenses/export/").status_code, 401)
