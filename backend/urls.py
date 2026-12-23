from django.conf import settings
from django.urls import include, path, re_path
from django.views.static import serve as static_serve
from django.views.generic import TemplateView

def frontend(request, path=""):
    if not path:
        path = "index.html"
    return static_serve(request, path, document_root=settings.FRONTEND_DIST)

from rest_framework.authtoken.views import obtain_auth_token
from rest_framework.routers import DefaultRouter

from expenses import views

router = DefaultRouter()
router.register("expenses", views.ExpenseViewSet, basename="expense")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("budgets", views.BudgetViewSet, basename="budget")

urlpatterns = [
    path("api/expenses/export/", views.export_expenses),
    path("api/", include(router.urls)),
    path("api/auth/register/", views.register),
    path("api/auth/login/", views.login),
    path("api/auth/token/", obtain_auth_token),
    path("api/summary/", views.summary),
]

if settings.DEBUG:
    urlpatterns += [
        re_path(r"^(?!api/)(?P<path>.*)$", frontend),
    ]
