const env = require('./env');

const notImplementedResponse = {
  501: {
    description: 'Endpoint scaffolded — not implemented yet',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorResponse' },
      },
    },
  },
};

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'BoardingLK Backend API',
    version: '1.0.0',
    description:
      'REST API documentation for BoardingLK (Node.js, Express, MySQL). Use the **Authorize** button with a JWT from `/api/auth/login` or `/api/auth/register` to test protected endpoints.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local development server',
    },
  ],
  tags: [
    { name: 'Health', description: 'API and database health checks' },
    { name: 'Auth', description: 'Registration, login, and authenticated profile' },
    { name: 'Users', description: 'Self-service profile & Admin Users CRUD' },
    { name: 'Boarding Houses', description: 'Boarding house CRUD (public browse, landlord/admin manage)' },
    { name: 'Rooms', description: 'Room CRUD under boarding houses (with images & rental plans)' },
    { name: 'Listings', description: 'Public datewise, categorywise, and planwise room availability filtering' },
    { name: 'Plans & Categories', description: 'Room categories and rental plans CRUD (public read, admin write)' },
    { name: 'Bookings', description: 'Customer bookings with date hold, auto-invoicing, and lifecycle management' },
    { name: 'Invoices', description: 'Invoices for bookings, customers, and landlords' },
    { name: 'Reviews', description: 'Boarding house reviews and public publishing' },
    { name: 'Web Reviews', description: 'Website-wide reviews by any user, moderated by admin, public approved list for guests' },
    { name: 'FAQs', description: 'Frequently Asked Questions (public active read, admin CRUD)' },
    { name: 'Landlord', description: 'Landlord booking management & legacy stubs' },
    { name: 'Alerts', description: 'Vacancy alert subscriptions (coming soon)' },
    { name: 'Admin', description: 'Admin moderation and user management' },
    { name: 'Upload', description: 'Multiple room image uploads & cleanup' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: { type: 'string', example: 'Error message' },
          message: { type: 'string', example: 'Error message' },
        },
      },
      RegisterRequest: {
        type: 'object',
        required: ['email', 'password', 'nic', 'full_name', 'phone'],
        properties: {
          email: { type: 'string', format: 'email', example: 'kasun@example.com' },
          password: { type: 'string', minLength: 6, example: 'Secret@123' },
          role: {
            type: 'string',
            enum: ['customer', 'landlord'],
            default: 'customer',
            example: 'customer',
          },
          nic: { type: 'string', example: '200012345678' },
          full_name: { type: 'string', example: 'Kasun Perera' },
          phone: { type: 'string', example: '0771234567' },
          date_of_birth: {
            type: 'string',
            format: 'date',
            nullable: true,
            example: '2000-05-15',
            description: 'Customer only (YYYY-MM-DD)',
          },
          gender: {
            type: 'string',
            enum: ['male', 'female', 'other'],
            nullable: true,
            example: 'male',
            description: 'Customer only',
          },
          address: {
            type: 'string',
            nullable: true,
            example: 'Colombo 07',
            description: 'Customer only',
          },
          description: {
            type: 'string',
            nullable: true,
            example: 'Clean rooms near University of Moratuwa',
            description: 'Landlord only',
          },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@boardinglk.lk' },
          password: { type: 'string', example: 'Admin@123' },
        },
      },
      UserObject: {
        type: 'object',
        properties: {
          user_id: { type: 'integer', example: 1 },
          email: { type: 'string', example: 'kasun@example.com' },
          role: { type: 'string', enum: ['customer', 'landlord', 'admin'], example: 'customer' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'], example: 'active' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          profile: { type: 'object', nullable: true },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Login successful' },
          data: {
            type: 'object',
            properties: {
              token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
              user: { $ref: '#/components/schemas/UserObject' },
            },
          },
        },
      },
      PaginationObject: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 25 },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          totalPages: { type: 'integer', example: 3 },
        },
      },
      BoardingHouseObject: {
        type: 'object',
        properties: {
          boarding_id: { type: 'integer', example: 1 },
          owner_id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Green Villa Boarding' },
          description: { type: 'string', nullable: true },
          address: { type: 'string', example: '45 Katubedda Road' },
          city: { type: 'string', example: 'Moratuwa' },
          contact_no: { type: 'string', example: '0771234567' },
          status: { type: 'string', enum: ['active', 'inactive', 'pending'], example: 'active' },
          owner_name: { type: 'string', example: 'Nimal Silva' },
          owner_phone: { type: 'string', example: '0719876543' },
          total_rooms: { type: 'integer', example: 6 },
          available_rooms: { type: 'integer', example: 4 },
          total_reviews: { type: 'integer', example: 12 },
          average_rating: { type: 'number', example: 4.75 },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      RoomImageObject: {
        type: 'object',
        properties: {
          image_id: { type: 'integer', example: 1 },
          room_id: { type: 'integer', nullable: true, example: 1 },
          image_url: { type: 'string', example: '/uploads/rooms/room-1700000000.png' },
          caption: { type: 'string', nullable: true, example: 'Front view' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      CategoryObject: {
        type: 'object',
        properties: {
          category_id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Single Room' },
          description: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['active', 'inactive'], example: 'active' },
          total_plans: { type: 'integer', example: 3 },
          active_plans: { type: 'integer', example: 3 },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      RentalPlanObject: {
        type: 'object',
        properties: {
          plan_id: { type: 'integer', example: 3 },
          category_id: { type: 'integer', example: 1 },
          plan_name: { type: 'string', example: 'Single Room - Monthly Stay' },
          duration_type: { type: 'string', enum: ['daily', 'weekly', 'monthly'], example: 'monthly' },
          duration_value: { type: 'integer', example: 1 },
          description: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['active', 'inactive'], example: 'active' },
          category_name: { type: 'string', example: 'Single Room' },
          category_status: { type: 'string', enum: ['active', 'inactive'], example: 'active' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      RoomRentalPlanObject: {
        type: 'object',
        properties: {
          room_rental_plan_id: { type: 'integer', example: 1 },
          room_id: { type: 'integer', example: 1 },
          plan_id: { type: 'integer', example: 3 },
          price: { type: 'number', example: 25000 },
          status: { type: 'string', enum: ['active', 'inactive'], example: 'active' },
          plan_name: { type: 'string', example: 'Single Room - Monthly Stay' },
          duration_type: { type: 'string', enum: ['daily', 'weekly', 'monthly'], example: 'monthly' },
          duration_value: { type: 'integer', example: 1 },
          category_id: { type: 'integer', example: 1 },
          category_name: { type: 'string', example: 'Single Room' },
        },
      },
      RoomObject: {
        type: 'object',
        properties: {
          room_id: { type: 'integer', example: 1 },
          boarding_id: { type: 'integer', example: 1 },
          room_number: { type: 'string', example: 'R101' },
          room_type: { type: 'string', example: 'Single Room' },
          capacity: { type: 'integer', example: 1 },
          is_shared: { type: 'boolean', example: false, description: 'True when shared room with capacity > 1' },
          max_bookable_slots: { type: 'integer', example: 1, description: 'Concurrent booking slots (equals capacity for shared rooms, 1 otherwise)' },
          occupied_slots: { type: 'integer', nullable: true, example: 0, description: 'Peak occupied slots for requested dates (null if no dates queried)' },
          remaining_slots: { type: 'integer', nullable: true, example: 1, description: 'Remaining bookable slots for requested dates (null if no dates queried)' },
          locked_gender: { type: 'string', enum: ['male', 'female', 'mixed'], nullable: true, example: null, description: 'Occupant gender locked by existing active bookings on shared rooms for requested dates' },
          description: { type: 'string', nullable: true },
          image_ids: { type: 'array', items: { type: 'integer' }, example: [1, 2] },
          images: { type: 'array', items: { $ref: '#/components/schemas/RoomImageObject' } },
          rental_plans: { type: 'array', items: { $ref: '#/components/schemas/RoomRentalPlanObject' } },
          status: { type: 'string', enum: ['available', 'occupied', 'maintenance'], example: 'available' },
          boarding_name: { type: 'string', example: 'Green Villa Boarding' },
          boarding_city: { type: 'string', example: 'Moratuwa' },
          boarding_status: { type: 'string', enum: ['active', 'inactive', 'pending'], example: 'active' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      BookingObject: {
        type: 'object',
        properties: {
          booking_id: { type: 'integer', example: 1 },
          customer_id: { type: 'integer', example: 1 },
          customer_gender: { type: 'string', enum: ['male', 'female', 'other'], nullable: true, example: 'male' },
          room_id: { type: 'integer', example: 1 },
          room_rental_plan_id: { type: 'integer', example: 1 },
          booking_date: { type: 'string', format: 'date-time' },
          check_in_date: { type: 'string', format: 'date', example: '2026-12-15' },
          check_out_date: { type: 'string', format: 'date', example: '2027-01-15' },
          total_amount: { type: 'number', example: 25000 },
          status: { type: 'string', enum: ['pending', 'confirmed', 'cancelled', 'completed'], example: 'pending' },
          expires_at: { type: 'string', format: 'date-time', nullable: true },
          is_expired: { type: 'boolean', example: false },
          notes: { type: 'string', nullable: true },
          cancelled_at: { type: 'string', format: 'date-time', nullable: true },
          cancellation_reason: { type: 'string', nullable: true },
          room_number: { type: 'string', example: 'R101' },
          boarding_id: { type: 'integer', example: 1 },
          boarding_name: { type: 'string', example: 'Green Villa Boarding' },
          plan_name: { type: 'string', example: 'Single Room - Monthly Stay' },
          latest_invoice_id: { type: 'integer', nullable: true, example: 1 },
          latest_payment_status: { type: 'string', enum: ['paid', 'unpaid', 'refunded'], nullable: true, example: 'unpaid' },
        },
      },
      InvoiceObject: {
        type: 'object',
        properties: {
          invoice_id: { type: 'integer', example: 1 },
          booking_id: { type: 'integer', example: 1 },
          amount: { type: 'number', example: 25000 },
          payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'], example: 'online' },
          payment_date: { type: 'string', format: 'date-time', nullable: true },
          payment_status: { type: 'string', enum: ['paid', 'unpaid', 'refunded'], example: 'unpaid' },
          booking_status: { type: 'string', enum: ['pending', 'confirmed', 'cancelled', 'completed'], example: 'pending' },
          customer_name: { type: 'string', example: 'Kasun Perera' },
          room_number: { type: 'string', example: 'R101' },
          boarding_id: { type: 'integer', example: 1 },
          boarding_name: { type: 'string', example: 'Green Villa Boarding' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      ReviewObject: {
        type: 'object',
        properties: {
          review_id: { type: 'integer', example: 1 },
          customer_id: { type: 'integer', example: 1 },
          boarding_id: { type: 'integer', example: 1 },
          booking_id: { type: 'integer', example: 1 },
          rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
          review_text: { type: 'string', nullable: true, example: 'Clean room and peaceful study environment.' },
          review_date: { type: 'string', format: 'date-time' },
          status: { type: 'string', enum: ['approved', 'pending', 'hidden'], example: 'approved' },
          customer_name: { type: 'string', example: 'Kasun Perera' },
          boarding_name: { type: 'string', example: 'Green Villa Boarding' },
          boarding_city: { type: 'string', example: 'Moratuwa' },
        },
      },
      WebReviewObject: {
        type: 'object',
        properties: {
          web_review_id: { type: 'integer', example: 1 },
          user_id: { type: 'integer', example: 2 },
          reviewer_name: { type: 'string', example: 'Kasun Perera' },
          reviewer_role: { type: 'string', enum: ['customer', 'landlord', 'admin'], example: 'customer' },
          reviewer_email: { type: 'string', format: 'email', nullable: true, example: 'kasun@example.com' },
          rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
          review_text: { type: 'string', nullable: true, example: 'Very helpful platform for finding student rooms.' },
          status: { type: 'string', enum: ['approved', 'pending', 'hidden'], example: 'approved' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      FaqObject: {
        type: 'object',
        properties: {
          faq_id: { type: 'integer', example: 1 },
          user_id: { type: 'integer', nullable: true, example: 2 },
          user_email: { type: 'string', format: 'email', nullable: true, example: 'guest@example.com', description: 'Included for landlord/admin/author only; omitted in public guest responses' },
          boarding_id: { type: 'integer', nullable: true, example: 1 },
          boarding_name: { type: 'string', nullable: true, example: 'Green Villa Boarding' },
          topic: { type: 'string', example: 'Are utilities included in monthly rent?' },
          reply_answer: {
            type: 'string',
            nullable: true,
            example: 'Yes, water and Wi-Fi are included in the monthly rent.',
          },
          replied_by_owner_id: { type: 'integer', nullable: true, example: 1 },
          replied_by_landlord_name: { type: 'string', nullable: true, example: 'Nimal Silva' },
          replied_at: { type: 'string', format: 'date-time', nullable: true },
          email_sent: { type: 'boolean', example: true },
          status: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive'], example: 'answered' },
          display_order: { type: 'integer', example: 0 },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'API root info',
        responses: {
          200: { description: 'BoardingLK API is running' },
        },
      },
    },
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Check API and MySQL database connectivity',
        responses: {
          200: {
            description: 'Database connected',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    database: { type: 'string', example: 'connected' },
                  },
                },
              },
            },
          },
          503: {
            description: 'Database disconnected',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new customer or landlord account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RegisterRequest' },
              examples: {
                customer: {
                  summary: 'Customer registration',
                  value: {
                    email: 'kasun@example.com',
                    password: 'Password123',
                    role: 'customer',
                    nic: '200012345678',
                    full_name: 'Kasun Perera',
                    phone: '0771234567',
                    gender: 'male',
                    date_of_birth: '2000-05-15',
                    address: 'Colombo 07',
                  },
                },
                landlord: {
                  summary: 'Landlord registration',
                  value: {
                    email: 'nimal.owner@example.com',
                    password: 'Password123',
                    role: 'landlord',
                    nic: '198812345678',
                    full_name: 'Nimal Silva',
                    phone: '0719876543',
                    description: 'Managed boarding house near Kelaniya',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Account created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          400: {
            description: 'Validation error',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          409: {
            description: 'Email or NIC already registered',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate with email and password',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          400: {
            description: 'Missing email or password',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          401: {
            description: 'Invalid credentials',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          403: {
            description: 'Account inactive or suspended',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get currently authenticated user and profile',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Authenticated user retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Authenticated user retrieved' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/UserObject' },
                      },
                    },
                  },
                },
              },
            },
          },
          401: {
            description: 'Missing or invalid JWT token',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Log out current user (JWT stateless acknowledgement)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Logged out successfully' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/users/landlords/{ownerId}': {
      get: {
        tags: ['Users'],
        summary: 'Publicly retrieve active landlord profile card by owner_id',
        parameters: [{ name: 'ownerId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Landlord profile retrieved successfully' },
          404: { description: 'Landlord not found' },
        },
      },
    },
    '/api/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get current user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Profile retrieved successfully' },
          401: { description: 'Unauthorized' },
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update current user profile (email and Customer/Landlord fields)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email' },
                  full_name: { type: 'string', example: 'Kasun Perera' },
                  phone: { type: 'string', example: '0771234567' },
                  nic: { type: 'string', example: '200012345678' },
                  date_of_birth: { type: 'string', format: 'date', example: '2000-05-15' },
                  gender: { type: 'string', enum: ['male', 'female', 'other'] },
                  address: { type: 'string', example: 'Colombo 07' },
                  description: { type: 'string', example: 'Landlord description' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Profile updated successfully' },
          400: { description: 'Validation error' },
          409: { description: 'Duplicate email or NIC' },
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Self-deactivate own account (requires current password)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['password'],
                properties: {
                  password: { type: 'string', example: 'Password123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Account deactivated successfully' },
          400: { description: 'Missing password or last active admin' },
          401: { description: 'Incorrect password' },
        },
      },
    },
    '/api/users/me/password': {
      patch: {
        tags: ['Users'],
        summary: 'Change current user password',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['current_password', 'new_password'],
                properties: {
                  current_password: { type: 'string', example: 'Password123' },
                  new_password: { type: 'string', minLength: 6, example: 'NewSecret@123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Password updated successfully' },
          400: { description: 'Validation error' },
          401: { description: 'Current password is incorrect' },
        },
      },
    },
    '/api/users': {
      get: {
        tags: ['Users'],
        summary: '[Admin] List users with pagination, filters, and search',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['customer', 'landlord', 'admin'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] } },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search by email, name, phone, or NIC' },
        ],
        responses: {
          200: { description: 'Users retrieved successfully' },
          401: { description: 'Unauthorized' },
          403: { description: 'Forbidden (admin only)' },
        },
      },
      post: {
        tags: ['Users'],
        summary: '[Admin] Create a new user (customer, landlord, or admin)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                allOf: [
                  { $ref: '#/components/schemas/RegisterRequest' },
                  {
                    type: 'object',
                    properties: {
                      role: { type: 'string', enum: ['customer', 'landlord', 'admin'] },
                      status: { type: 'string', enum: ['active', 'inactive', 'suspended'], default: 'active' },
                    },
                  },
                ],
              },
            },
          },
        },
        responses: {
          201: { description: 'User created successfully' },
          400: { description: 'Validation error' },
          409: { description: 'Email or NIC already exists' },
        },
      },
    },
    '/api/users/{id}': {
      get: {
        tags: ['Users'],
        summary: '[Admin] Get user and profile by ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'User retrieved successfully' },
          404: { description: 'User not found' },
        },
      },
      patch: {
        tags: ['Users'],
        summary: '[Admin] Update user credentials, status, and profile',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 6 },
                  status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
                  full_name: { type: 'string' },
                  phone: { type: 'string' },
                  nic: { type: 'string' },
                  date_of_birth: { type: 'string', format: 'date' },
                  gender: { type: 'string', enum: ['male', 'female', 'other'] },
                  address: { type: 'string' },
                  description: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User updated successfully' },
          400: { description: 'Validation error' },
          404: { description: 'User not found' },
          409: { description: 'Duplicate email or NIC' },
        },
      },
      delete: {
        tags: ['Users'],
        summary: '[Admin] Delete user (or ?soft=true to deactivate)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'User deleted or deactivated' },
          404: { description: 'User not found' },
          409: { description: 'User has linked bookings/records' },
        },
      },
    },
    '/api/users/customers': {
      get: {
        tags: ['Users'],
        summary: '[Admin] List customer users with pagination and search',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Customers retrieved successfully' },
          403: { description: 'Admin only' },
        },
      },
    },
    '/api/users/landlords': {
      get: {
        tags: ['Users'],
        summary: '[Admin] List landlord users with pagination and search',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Landlords retrieved successfully' },
          403: { description: 'Admin only' },
        },
      },
    },
    '/api/users/{id}/status': {
      patch: {
        tags: ['Users'],
        summary: '[Admin] Update user status (also supports PUT)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User status updated successfully' },
          404: { description: 'User not found' },
        },
      },
    },
    '/api/users/{id}/password': {
      patch: {
        tags: ['Users'],
        summary: '[Admin] Reset a user password',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['new_password'],
                properties: {
                  new_password: { type: 'string', minLength: 6, example: 'ResetPass@123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User password reset successfully' },
          400: { description: 'Validation error' },
          404: { description: 'User not found' },
        },
      },
    },
    '/api/listings': {
      get: {
        tags: ['Listings'],
        summary: 'Search available rooms with datewise, categorywise, planwise, price, and city filters',
        parameters: [
          { name: 'check_in', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-10' }, description: 'Start date (YYYY-MM-DD); requires check_out' },
          { name: 'check_out', in: 'query', schema: { type: 'string', format: 'date', example: '2027-01-10' }, description: 'End date (YYYY-MM-DD); requires check_in' },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'category_ids', in: 'query', schema: { type: 'string', example: '1,2' } },
          { name: 'plan_id', in: 'query', schema: { type: 'integer' } },
          { name: 'duration_type', in: 'query', schema: { type: 'string', enum: ['daily', 'weekly', 'monthly'] } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'min_price', in: 'query', schema: { type: 'number' } },
          { name: 'max_price', in: 'query', schema: { type: 'number' } },
          { name: 'min_capacity', in: 'query', schema: { type: 'integer' } },
          { name: 'room_type', in: 'query', schema: { type: 'string' } },
          {
            name: 'gender',
            in: 'query',
            schema: { type: 'string', enum: ['male', 'female'] },
            description: 'Optional customer gender; excludes shared rooms already locked to the opposite gender for the queried dates',
          },
          { name: 'min_rating', in: 'query', schema: { type: 'number', minimum: 1, maximum: 5 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['price_asc', 'price_desc', 'rating_desc', 'newest'], default: 'newest' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Available room listings retrieved successfully' },
          400: { description: 'Invalid filter parameter or date range' },
        },
      },
    },
    '/api/listings/rooms/{roomId}/availability': {
      get: {
        tags: ['Listings'],
        summary: 'Check whether a room (and shared-room slots/gender lock) is available for a date range',
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'check_in', in: 'query', required: true, schema: { type: 'string', format: 'date', example: '2026-12-10' } },
          { name: 'check_out', in: 'query', required: true, schema: { type: 'string', format: 'date', example: '2027-01-10' } },
          {
            name: 'gender',
            in: 'query',
            schema: { type: 'string', enum: ['male', 'female'] },
            description: 'Optional prospective guest gender to check gender compatibility on shared rooms',
          },
        ],
        responses: {
          200: { description: 'Availability status retrieved' },
          400: { description: 'Invalid date range or gender parameter' },
          404: { description: 'Room not found' },
        },
      },
    },
    '/api/listings/{id}': {
      get: {
        tags: ['Listings'],
        summary: 'Get active boarding house details and room availability for optional dates/category/plan',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'Boarding house ID' },
          { name: 'check_in', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'check_out', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'plan_id', in: 'query', schema: { type: 'integer' } },
          { name: 'duration_type', in: 'query', schema: { type: 'string', enum: ['daily', 'weekly', 'monthly'] } },
          { name: 'gender', in: 'query', schema: { type: 'string', enum: ['male', 'female'] } },
        ],
        responses: {
          200: { description: 'Listing details retrieved successfully' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/categories': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'List room categories (public sees active; admin can filter inactive/all)',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
        ],
        responses: {
          200: { description: 'Categories retrieved successfully' },
        },
      },
      post: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Create a new room category',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Studio Apartment' },
                  description: { type: 'string', example: 'Self-contained studio unit' },
                  status: { type: 'string', enum: ['active', 'inactive'], default: 'active' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Category created successfully' },
          403: { description: 'Admin only' },
          409: { description: 'Duplicate category name' },
        },
      },
    },
    '/api/categories/{id}': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'Get category by ID with its rental plans',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Category retrieved successfully' },
          404: { description: 'Category not found' },
        },
      },
      patch: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Update a category',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  status: { type: 'string', enum: ['active', 'inactive'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Category updated successfully' },
          404: { description: 'Category not found' },
          409: { description: 'Duplicate category name' },
        },
      },
      delete: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Delete (or ?soft=true to deactivate) a category',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'Category deleted or deactivated' },
          404: { description: 'Category not found' },
          409: { description: 'Category has linked rental plans; use ?soft=true' },
        },
      },
    },
    '/api/plans': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'List rental plans (public sees active; admin can filter inactive/all)',
        parameters: [
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'duration_type', in: 'query', schema: { type: 'string', enum: ['daily', 'weekly', 'monthly'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
        ],
        responses: {
          200: { description: 'Rental plans retrieved successfully' },
        },
      },
      post: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Create a rental plan under a category',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['category_id', 'plan_name', 'duration_type'],
                properties: {
                  category_id: { type: 'integer', example: 1 },
                  plan_name: { type: 'string', example: 'Single Room - Semester (6 Months)' },
                  duration_type: { type: 'string', enum: ['daily', 'weekly', 'monthly'], example: 'monthly' },
                  duration_value: { type: 'integer', minimum: 1, default: 1, example: 6 },
                  description: { type: 'string', example: '6-month student semester package' },
                  status: { type: 'string', enum: ['active', 'inactive'], default: 'active' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Rental plan created successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Admin only' },
          404: { description: 'Category not found' },
        },
      },
    },
    '/api/plans/category/{categoryId}': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'List rental plans for a specific category',
        parameters: [
          { name: 'categoryId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
        ],
        responses: {
          200: { description: 'Category rental plans retrieved successfully' },
          404: { description: 'Category not found' },
        },
      },
    },
    '/api/plans/{id}': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'Get a single rental plan by ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Rental plan retrieved successfully' },
          404: { description: 'Rental plan not found' },
        },
      },
      patch: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Update a rental plan',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  category_id: { type: 'integer' },
                  plan_name: { type: 'string' },
                  duration_type: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
                  duration_value: { type: 'integer', minimum: 1 },
                  description: { type: 'string' },
                  status: { type: 'string', enum: ['active', 'inactive'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Rental plan updated successfully' },
          404: { description: 'Rental plan or category not found' },
        },
      },
      delete: {
        tags: ['Plans & Categories'],
        summary: '[Admin] Delete (or ?soft=true to deactivate) a rental plan',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'Rental plan deleted or deactivated' },
          404: { description: 'Rental plan not found' },
          409: { description: 'Rental plan is assigned to rooms; use ?soft=true' },
        },
      },
    },
    '/api/plans/{planId}/rooms': {
      get: {
        tags: ['Plans & Categories'],
        summary: 'List rooms assigned to a rental plan',
        parameters: [
          { name: 'planId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
          { name: 'mine', in: 'query', schema: { type: 'boolean', default: false }, description: 'Landlord only: list own rooms including pending boarding houses' },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Rooms assigned to rental plan retrieved successfully' },
          404: { description: 'Rental plan not found' },
        },
      },
      post: {
        tags: ['Plans & Categories'],
        summary: '[Landlord/Admin] Assign one or multiple rooms with prices to a rental plan',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'planId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              examples: {
                singleRoom: {
                  summary: 'Assign one room to this plan',
                  value: { room_id: 1, price: 25000, status: 'active' },
                },
                multipleRoomsWithSharedPrice: {
                  summary: 'Assign multiple room_ids with shared price',
                  value: { room_ids: [1, 2, 3], price: 25000, status: 'active' },
                },
                multipleRoomsWithIndividualPrices: {
                  summary: 'Assign multiple rooms with individual prices',
                  value: {
                    rooms: [
                      { room_id: 1, price: 25000 },
                      { room_id: 2, price: 28000, status: 'active' },
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Room(s) assigned to rental plan successfully' },
          400: { description: 'Validation error or inactive plan/category' },
          403: { description: 'Forbidden (not owner of one or more rooms)' },
          404: { description: 'Plan or room not found' },
          409: { description: 'Room already assigned to this plan' },
        },
      },
    },
    '/api/room-rental-plans': {
      get: {
        tags: ['Rooms'],
        summary: 'List RoomRentalPlan assignments (filter by room_id, plan_id, boarding_id, status)',
        parameters: [
          { name: 'room_id', in: 'query', schema: { type: 'integer' } },
          { name: 'plan_id', in: 'query', schema: { type: 'integer' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
          { name: 'mine', in: 'query', schema: { type: 'boolean', default: false } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Room rental plans retrieved successfully' },
        },
      },
      post: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Create RoomRentalPlan assignment(s) (single or batch rooms to a plan)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              examples: {
                single: {
                  summary: 'Single room_id + plan_id + price',
                  value: { room_id: 1, plan_id: 3, price: 25000, status: 'active' },
                },
                batchRoomIds: {
                  summary: 'Multiple room_ids to one plan_id',
                  value: { plan_id: 3, room_ids: [1, 2], price: 25000 },
                },
                batchRooms: {
                  summary: 'Multiple rooms with individual prices',
                  value: {
                    plan_id: 3,
                    rooms: [
                      { room_id: 1, price: 25000 },
                      { room_id: 2, price: 27000 },
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Room(s) assigned to rental plan successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Plan or room not found' },
          409: { description: 'Duplicate room/plan assignment' },
        },
      },
    },
    '/api/room-rental-plans/{id}': {
      get: {
        tags: ['Rooms'],
        summary: 'Get a RoomRentalPlan assignment by room_rental_plan_id',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Room rental plan retrieved successfully' },
          404: { description: 'Not found' },
        },
      },
      patch: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Update a RoomRentalPlan by room_rental_plan_id (also supports PUT)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  room_id: { type: 'integer' },
                  plan_id: { type: 'integer' },
                  price: { type: 'number', example: 26000 },
                  status: { type: 'string', enum: ['active', 'inactive'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Room rental plan updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Not found' },
          409: { description: 'Duplicate room/plan assignment' },
        },
      },
      delete: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Delete (or ?soft=true deactivate) a RoomRentalPlan by ID',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'Room rental plan deleted or deactivated' },
          403: { description: 'Forbidden' },
          404: { description: 'Not found' },
          409: { description: 'Has existing bookings; use ?soft=true' },
        },
      },
    },
    '/api/bookings': {
      get: {
        tags: ['Bookings'],
        summary: '[Customer] List my bookings with filters',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'confirmed', 'cancelled', 'completed'] } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'from_date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to_date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Customer bookings retrieved successfully' },
        },
      },
      post: {
        tags: ['Bookings'],
        summary: '[Customer] Create a booking (30-min pending hold) and auto-generate initial unpaid invoice',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['room_rental_plan_id', 'check_in_date'],
                properties: {
                  room_rental_plan_id: { type: 'integer', example: 1 },
                  check_in_date: { type: 'string', format: 'date', example: '2026-12-15' },
                  check_out_date: { type: 'string', format: 'date', example: '2027-01-15', description: 'Optional if units is provided' },
                  units: { type: 'integer', minimum: 1, example: 1, description: 'Optional number of plan periods; auto-calculates check_out_date' },
                  payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'], default: 'online' },
                  generate_invoice: { type: 'boolean', default: true },
                  notes: { type: 'string', example: 'Arriving around 2 PM' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Booking created and invoice generated' },
          400: { description: 'Validation error, inactive room/plan, or missing male/female profile gender for shared room' },
          404: { description: 'Room rental plan not found' },
          409: { description: 'Room/shared-room full, duplicate customer booking, or shared-room gender mismatch for selected dates' },
        },
      },
    },
    '/api/bookings/{id}': {
      get: {
        tags: ['Bookings'],
        summary: 'Get booking details and invoices (customer owner, landlord owner, or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Booking retrieved successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
        },
      },
    },
    '/api/bookings/{id}/cancel': {
      patch: {
        tags: ['Bookings'],
        summary: '[Customer] Cancel own pending or confirmed booking',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  cancellation_reason: { type: 'string', example: 'Travel plans changed' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Booking cancelled successfully' },
          400: { description: 'Already cancelled or completed' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
        },
      },
    },
    '/api/bookings/{id}/invoice': {
      get: {
        tags: ['Invoices'],
        summary: 'Get invoices for a specific booking (by booking_id)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'Booking ID' }],
        responses: {
          200: { description: 'Booking invoices retrieved successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
        },
      },
      post: {
        tags: ['Invoices'],
        summary: 'Create an invoice under a booking (by booking_id)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'Booking ID' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['payment_method'],
                properties: {
                  amount: { type: 'number', example: 25000, description: 'Optional; defaults to booking total_amount' },
                  payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'], example: 'online' },
                  payment_status: { type: 'string', enum: ['paid', 'unpaid', 'refunded'], default: 'unpaid', example: 'paid' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Invoice created successfully' },
          400: { description: 'Validation error or cancelled booking' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
          409: { description: 'Paid invoice already exists for this booking' },
        },
      },
    },
    '/api/invoices': {
      get: {
        tags: ['Invoices'],
        summary: 'List invoices scoped to caller role (customer -> own, landlord -> own houses, admin -> all)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'booking_id', in: 'query', schema: { type: 'integer' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'payment_status', in: 'query', schema: { type: 'string', enum: ['paid', 'unpaid', 'refunded'] } },
          { name: 'payment_method', in: 'query', schema: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Invoices retrieved successfully' },
        },
      },
      post: {
        tags: ['Invoices'],
        summary: 'Create an invoice by passing booking_id in request body',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['booking_id', 'payment_method'],
                properties: {
                  booking_id: { type: 'integer', example: 1 },
                  amount: { type: 'number', example: 25000, description: 'Optional; defaults to booking total_amount' },
                  payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'], example: 'card' },
                  payment_status: { type: 'string', enum: ['paid', 'unpaid', 'refunded'], default: 'unpaid', example: 'paid' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Invoice created successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
          409: { description: 'Paid invoice already exists for this booking' },
        },
      },
    },
    '/api/invoices/customer': {
      get: {
        tags: ['Invoices'],
        summary: '[Customer] Get all invoices for the logged-in customer',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'booking_id', in: 'query', schema: { type: 'integer' } },
          { name: 'payment_status', in: 'query', schema: { type: 'string', enum: ['paid', 'unpaid', 'refunded'] } },
          { name: 'payment_method', in: 'query', schema: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Customer invoices retrieved successfully' },
          403: { description: 'Customer role required' },
        },
      },
    },
    '/api/invoices/landlord': {
      get: {
        tags: ['Invoices'],
        summary: '[Landlord] Get all invoices for the logged-in landlord boarding houses',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'booking_id', in: 'query', schema: { type: 'integer' } },
          { name: 'payment_status', in: 'query', schema: { type: 'string', enum: ['paid', 'unpaid', 'refunded'] } },
          { name: 'payment_method', in: 'query', schema: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Landlord invoices retrieved successfully' },
          403: { description: 'Landlord role required' },
        },
      },
    },
    '/api/landlord/invoices': {
      get: {
        tags: ['Invoices'],
        summary: '[Landlord] Get all invoices for landlord (alias of GET /api/invoices/landlord)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'booking_id', in: 'query', schema: { type: 'integer' } },
          { name: 'payment_status', in: 'query', schema: { type: 'string', enum: ['paid', 'unpaid', 'refunded'] } },
          { name: 'payment_method', in: 'query', schema: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Landlord invoices retrieved successfully' },
        },
      },
    },
    '/api/invoices/{id}': {
      get: {
        tags: ['Invoices'],
        summary: 'Get a single invoice by ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Invoice retrieved successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Invoice not found' },
        },
      },
      patch: {
        tags: ['Invoices'],
        summary: 'Update invoice payment_status or payment_method',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  payment_status: { type: 'string', enum: ['paid', 'unpaid', 'refunded'] },
                  payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'online'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Invoice updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Invoice not found' },
        },
      },
    },
    '/api/reviews': {
      get: {
        tags: ['Reviews'],
        summary: 'Publicly list approved reviews across active boarding houses',
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'min_rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Public reviews retrieved successfully' },
        },
      },
      post: {
        tags: ['Reviews'],
        summary: '[Customer] Place a review on a confirmed/completed booking',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['booking_id', 'rating'],
                properties: {
                  booking_id: { type: 'integer', example: 1 },
                  boarding_id: { type: 'integer', example: 1, description: 'Optional; verified against booking if provided' },
                  rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
                  review_text: { type: 'string', example: 'Clean room, friendly landlord, close to campus.' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Review submitted and pending approval' },
          400: { description: 'Validation or booking status error' },
          403: { description: 'Forbidden (not your booking or not a customer)' },
          404: { description: 'Booking not found' },
          409: { description: 'Booking already reviewed' },
        },
      },
    },
    '/api/reviews/boarding/{boardingId}': {
      get: {
        tags: ['Reviews'],
        summary: 'Get reviews and rating summary for a boarding house (public sees approved; owning landlord can filter all/pending/hidden)',
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['approved', 'pending', 'hidden', 'all'] }, description: 'Owning landlord only for non-approved statuses' },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding house reviews and rating summary retrieved' },
          403: { description: 'Only the boarding house owner can view non-approved reviews' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/reviews/{id}/status': {
      patch: {
        tags: ['Reviews'],
        summary: '[Landlord] Approve (publish to web), hide, or set review pending for own boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Review moderation status updated' },
          403: { description: 'Forbidden (not owner of this boarding house)' },
          404: { description: 'Review not found' },
        },
      },
    },
    '/api/reviews/me': {
      get: {
        tags: ['Reviews'],
        summary: '[Customer] List my submitted reviews (pending, approved, hidden)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Customer reviews retrieved' },
        },
      },
    },
    '/api/reviews/{id}': {
      patch: {
        tags: ['Reviews'],
        summary: '[Customer] Update own review (queues for re-approval)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  rating: { type: 'integer', minimum: 1, maximum: 5, example: 4 },
                  review_text: { type: 'string', example: 'Updated review comment' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Review updated' },
          403: { description: 'Not your review' },
          404: { description: 'Review not found' },
        },
      },
      delete: {
        tags: ['Reviews'],
        summary: '[Customer/Admin] Delete a review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Review deleted' },
          403: { description: 'Forbidden' },
          404: { description: 'Review not found' },
        },
      },
    },
    '/api/boarding-houses': {
      get: {
        tags: ['Boarding Houses'],
        summary: 'List boarding houses (public sees active; landlord ?mine=true or admin sees all)',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'pending', 'all'] } },
          { name: 'mine', in: 'query', schema: { type: 'boolean', default: false }, description: 'Landlord only: return own boarding houses' },
          { name: 'owner_id', in: 'query', schema: { type: 'integer' } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding houses retrieved successfully' },
        },
      },
      post: {
        tags: ['Boarding Houses'],
        summary: '[Landlord/Admin] Create a boarding house',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'address', 'city', 'contact_no'],
                properties: {
                  owner_id: { type: 'integer', description: 'Required when called by admin; inferred for landlord' },
                  name: { type: 'string', example: 'Green Villa Boarding' },
                  description: { type: 'string', example: 'Quiet rooms 500m from University of Moratuwa' },
                  address: { type: 'string', example: '45 Katubedda Road' },
                  city: { type: 'string', example: 'Moratuwa' },
                  contact_no: { type: 'string', example: '0771234567' },
                  status: { type: 'string', enum: ['active', 'inactive', 'pending'], description: 'Optional for admin only' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Boarding house created' },
          400: { description: 'Validation error' },
        },
      },
    },
    '/api/boarding-houses/{id}': {
      get: {
        tags: ['Boarding Houses'],
        summary: 'Get boarding house by ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Boarding house retrieved successfully' },
          404: { description: 'Boarding house not found' },
        },
      },
      patch: {
        tags: ['Boarding Houses'],
        summary: '[Landlord/Admin] Update boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  owner_id: { type: 'integer', description: 'Admin only' },
                  name: { type: 'string' },
                  description: { type: 'string' },
                  address: { type: 'string' },
                  city: { type: 'string' },
                  contact_no: { type: 'string' },
                  status: { type: 'string', enum: ['active', 'inactive', 'pending'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Boarding house updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Boarding house not found' },
        },
      },
      delete: {
        tags: ['Boarding Houses'],
        summary: '[Landlord/Admin] Delete (or ?soft=true to deactivate) boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'Boarding house deleted or deactivated' },
          403: { description: 'Forbidden' },
          404: { description: 'Boarding house not found' },
          409: { description: 'Has linked bookings; use ?soft=true' },
        },
      },
    },
    '/api/boarding-houses/{boardingId}/rooms': {
      get: {
        tags: ['Rooms'],
        summary: 'List rooms under a boarding house',
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['available', 'occupied', 'maintenance'] } },
          { name: 'room_type', in: 'query', schema: { type: 'string' } },
          { name: 'min_capacity', in: 'query', schema: { type: 'integer' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding house rooms retrieved successfully' },
          404: { description: 'Boarding house not found' },
        },
      },
      post: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Add a room under a boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['room_number', 'room_type'],
                properties: {
                  room_number: { type: 'string', example: 'R101' },
                  room_type: { type: 'string', example: 'Single Room' },
                  capacity: { type: 'integer', minimum: 1, default: 1, example: 1 },
                  description: { type: 'string', example: 'Attached bathroom, ceiling fan, study desk' },
                  status: { type: 'string', enum: ['available', 'occupied', 'maintenance'], default: 'available' },
                  image_ids: {
                    type: 'array',
                    items: { type: 'integer' },
                    example: [1, 2],
                    description: 'Optional array of image_id values returned by POST /api/upload/rooms',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Room created successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden (not owner of this boarding house)' },
          404: { description: 'Boarding house not found' },
          409: { description: 'Duplicate room_number in this boarding house' },
        },
      },
    },
    '/api/boarding-houses/{boardingId}/reviews': {
      get: {
        tags: ['Boarding Houses'],
        summary: 'Get reviews for a boarding house (owning landlord dashboard defaults to all statuses; public sees approved)',
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['approved', 'pending', 'hidden', 'all'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding house reviews retrieved successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/boarding-houses/{boardingId}/reviews/{id}/status': {
      patch: {
        tags: ['Boarding Houses'],
        summary: '[Landlord] Approve, hide, or set pending a review under own boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Review status updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Review not found' },
        },
      },
    },
    '/api/rooms': {
      get: {
        tags: ['Rooms'],
        summary: 'List/filter rooms across boarding houses',
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['available', 'occupied', 'maintenance'] } },
          { name: 'room_type', in: 'query', schema: { type: 'string' } },
          { name: 'min_capacity', in: 'query', schema: { type: 'integer' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'mine', in: 'query', schema: { type: 'boolean', default: false }, description: 'Landlord only: include rooms in own non-active houses' },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Rooms retrieved successfully' },
        },
      },
      post: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Create a room (passing boarding_id in body)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['boarding_id', 'room_number', 'room_type'],
                properties: {
                  boarding_id: { type: 'integer', example: 1 },
                  room_number: { type: 'string', example: 'R102' },
                  room_type: { type: 'string', example: 'Shared Room' },
                  capacity: { type: 'integer', minimum: 1, default: 1, example: 2 },
                  description: { type: 'string', example: 'Two beds with individual wardrobes' },
                  status: { type: 'string', enum: ['available', 'occupied', 'maintenance'], default: 'available' },
                  image_ids: {
                    type: 'array',
                    items: { type: 'integer' },
                    example: [1, 2],
                    description: 'Optional array of image_id values returned by POST /api/upload/rooms',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Room created successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Boarding house not found' },
          409: { description: 'Duplicate room_number in this boarding house' },
        },
      },
    },
    '/api/boarding-houses/{boardingId}/reviews': {
      get: {
        tags: ['Boarding Houses'],
        summary: 'Get reviews for a boarding house (owning landlord dashboard defaults to all statuses; public sees approved)',
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['approved', 'pending', 'hidden', 'all'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding house reviews retrieved successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/boarding-houses/{boardingId}/reviews/{id}/status': {
      patch: {
        tags: ['Boarding Houses'],
        summary: '[Landlord] Approve, hide, or set pending a review under own boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boardingId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Review status updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Review not found' },
        },
      },
    },
    '/api/rooms/{id}': {
      get: {
        tags: ['Rooms'],
        summary: 'Get room details (including images and rental plans)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Room retrieved successfully' },
          404: { description: 'Room not found' },
        },
      },
      patch: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Update room details or status',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  room_number: { type: 'string' },
                  room_type: { type: 'string' },
                  capacity: { type: 'integer', minimum: 1 },
                  description: { type: 'string' },
                  status: { type: 'string', enum: ['available', 'occupied', 'maintenance'] },
                  image_ids: {
                    type: 'array',
                    items: { type: 'integer' },
                    description: 'Optional full list of image_id values for this room (attaches new, removes omitted)',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Room updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Room not found' },
          409: { description: 'Duplicate room_number in this boarding house' },
        },
      },
      delete: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Delete a room',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Room deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Room not found' },
          409: { description: 'Room has existing bookings' },
        },
      },
    },
    '/api/rooms/{roomId}/plans': {
      get: {
        tags: ['Rooms'],
        summary: 'List rental plans and prices assigned to a room',
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'all'] } },
        ],
        responses: {
          200: { description: 'Room rental plans retrieved successfully' },
          404: { description: 'Room not found' },
        },
      },
      post: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Assign one or more rental plans with prices to a room',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              examples: {
                single: {
                  summary: 'Assign a single plan',
                  value: { plan_id: 3, price: 25000, status: 'active' },
                },
                batch: {
                  summary: 'Assign multiple plans at once',
                  value: {
                    plans: [
                      { plan_id: 1, price: 1500 },
                      { plan_id: 2, price: 9000 },
                      { plan_id: 3, price: 25000 },
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Rental plan(s) assigned to room successfully' },
          400: { description: 'Validation error or inactive plan/category' },
          403: { description: 'Forbidden (not owner of this room)' },
          404: { description: 'Room or rental plan not found' },
          409: { description: 'Rental plan already assigned to this room' },
        },
      },
    },
    '/api/rooms/{roomId}/plans/{roomRentalPlanId}': {
      patch: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Update price, status, or plan of a room rental plan',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'roomRentalPlanId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  plan_id: { type: 'integer' },
                  price: { type: 'number', example: 27500 },
                  status: { type: 'string', enum: ['active', 'inactive'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Room rental plan updated successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Room or assignment not found' },
          409: { description: 'Duplicate plan assignment on room' },
        },
      },
      delete: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Remove (or ?soft=true deactivate) a rental plan from a room',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'roomRentalPlanId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'soft', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'Room rental plan removed or deactivated' },
          403: { description: 'Forbidden' },
          404: { description: 'Room or assignment not found' },
          409: { description: 'Has existing bookings; use ?soft=true' },
        },
      },
    },
    '/api/landlord/boarding-houses': {
      get: {
        tags: ['Landlord'],
        summary: '[Stub] List landlord boarding houses',
        security: [{ bearerAuth: [] }],
        responses: notImplementedResponse,
      },
    },
    '/api/landlord/bookings': {
      get: {
        tags: ['Landlord'],
        summary: '[Landlord] List bookings for my boarding houses',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'room_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'confirmed', 'cancelled', 'completed'] } },
          { name: 'from_date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to_date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Landlord bookings retrieved successfully' },
        },
      },
    },
    '/api/landlord/bookings/{bookingId}': {
      patch: {
        tags: ['Landlord'],
        summary: '[Landlord] Confirm, complete, or cancel a booking on my boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'bookingId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['confirmed', 'cancelled', 'completed'] },
                  cancellation_reason: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Booking status updated successfully' },
          400: { description: 'Invalid transition' },
          403: { description: 'Forbidden' },
          404: { description: 'Booking not found' },
          409: { description: 'Overlapping booking conflict' },
        },
      },
    },
    '/api/landlord/reviews': {
      get: {
        tags: ['Landlord'],
        summary: '[Landlord] List reviews across all my boarding houses',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'hidden', 'all'], default: 'all' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Landlord boarding house reviews retrieved successfully' },
        },
      },
    },
    '/api/landlord/reviews/{id}/status': {
      patch: {
        tags: ['Landlord'],
        summary: '[Landlord] Approve (publish to web), hide, or set review pending',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Review moderation status updated' },
          403: { description: 'Forbidden (not owner of this boarding house)' },
          404: { description: 'Review not found' },
        },
      },
    },
    '/api/alerts/subscribe': {
      post: {
        tags: ['Alerts'],
        summary: '[Stub] Subscribe to vacancy alerts',
        responses: notImplementedResponse,
      },
    },
    '/api/admin/stats': {
      get: {
        tags: ['Admin'],
        summary: '[Stub] Admin dashboard statistics',
        security: [{ bearerAuth: [] }],
        responses: notImplementedResponse,
      },
    },
    '/api/admin/users': {
      get: {
        tags: ['Admin'],
        summary: '[Admin] List users (alias of GET /api/users)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['customer', 'landlord', 'admin'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Users retrieved successfully' },
        },
      },
    },
    '/api/admin/users/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: '[Admin] Update user status (alias of PATCH /api/users/{id}/status)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User status updated successfully' },
        },
      },
    },
    '/api/admin/boarding-houses/pending': {
      get: {
        tags: ['Admin'],
        summary: '[Admin] List boarding houses for moderation (defaults to pending)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'active', 'inactive', 'all'], default: 'pending' } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Boarding houses retrieved for moderation' },
        },
      },
    },
    '/api/admin/boarding-houses/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: '[Admin] Approve (active) or deactivate boarding house',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['active', 'inactive', 'pending'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Boarding house status updated' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/web-reviews': {
      get: {
        tags: ['Web Reviews'],
        summary: '[Public] List approved website reviews (no login required; admin may filter status)',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['approved', 'pending', 'hidden', 'all'], default: 'approved' },
            description: 'Guests/non-admins can only view approved; admin may filter by pending, hidden, or all',
          },
          { name: 'min_rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'Web reviews fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Only admin can filter non-approved web reviews' },
        },
      },
      post: {
        tags: ['Web Reviews'],
        summary: '[Any Logged-in User] Submit a website review (starts as pending for admin approval)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['rating'],
                properties: {
                  rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
                  review_text: { type: 'string', nullable: true, example: 'Smooth search and booking workflow!' },
                  text: { type: 'string', nullable: true, description: 'Alias for review_text' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Web review submitted successfully and is pending admin approval' },
          400: { description: 'Validation error' },
        },
      },
    },
    '/api/web-reviews/me': {
      get: {
        tags: ['Web Reviews'],
        summary: '[Any Logged-in User] Get website reviews submitted by the current user',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['approved', 'pending', 'hidden'] } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'Your web reviews fetched successfully' },
          400: { description: 'Invalid query parameters' },
        },
      },
    },
    '/api/web-reviews/{id}': {
      get: {
        tags: ['Web Reviews'],
        summary: '[Public / Author / Admin] Get a single website review (approved is public to guests)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Web review fetched successfully' },
          403: { description: 'Only approved web reviews are publicly visible' },
          404: { description: 'Web review not found' },
        },
      },
      patch: {
        tags: ['Web Reviews'],
        summary: '[Author] Update own website review (resets status to pending)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  rating: { type: 'integer', minimum: 1, maximum: 5 },
                  review_text: { type: 'string', nullable: true },
                  text: { type: 'string', nullable: true, description: 'Alias for review_text' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Web review updated and submitted for admin approval' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'Web review not found' },
        },
      },
      delete: {
        tags: ['Web Reviews'],
        summary: '[Author/Admin] Delete a website review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Web review deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Web review not found' },
        },
      },
    },
    '/api/web-reviews/{id}/status': {
      patch: {
        tags: ['Web Reviews', 'Admin'],
        summary: '[Admin] Approve, hide, or set pending a website review (alias of /api/admin/web-reviews/{id}/status)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Web review status updated successfully' },
          400: { description: 'Invalid status' },
          403: { description: 'Forbidden' },
          404: { description: 'Web review not found' },
        },
      },
    },
    '/api/admin/web-reviews': {
      get: {
        tags: ['Admin', 'Web Reviews'],
        summary: '[Admin] List all website reviews with optional filters',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'hidden', 'all'], default: 'all' } },
          { name: 'user_id', in: 'query', schema: { type: 'integer' } },
          { name: 'min_rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'Web reviews fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/admin/web-reviews/pending': {
      get: {
        tags: ['Admin', 'Web Reviews'],
        summary: '[Admin] List website reviews for moderation (defaults to pending)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'hidden', 'all'], default: 'pending' } },
          { name: 'user_id', in: 'query', schema: { type: 'integer' } },
          { name: 'min_rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'Pending web reviews fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/admin/web-reviews/{id}/status': {
      patch: {
        tags: ['Admin', 'Web Reviews'],
        summary: '[Admin] Approve, hide, or set pending a website review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['approved', 'pending', 'hidden'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Web review status updated successfully' },
          400: { description: 'Invalid status' },
          403: { description: 'Forbidden' },
          404: { description: 'Web review not found' },
        },
      },
    },
    '/api/faqs': {
      get: {
        tags: ['FAQs'],
        summary: '[Public] List active/answered FAQs (no login required; admin may filter status)',
        parameters: [
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' }, description: 'Optional boarding house ID filter' },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive', 'all'], default: 'active' },
            description: 'Guests see answered/active FAQs; admin may also filter pending, inactive, or all',
          },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search topic, reply_answer, or boarding house name' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'FAQs fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Only admin can filter non-public FAQs' },
        },
      },
      post: {
        tags: ['FAQs', 'Admin'],
        summary: '[Admin] Create a pre-answered FAQ item',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['topic', 'reply_answer'],
                properties: {
                  topic: { type: 'string', maxLength: 255, example: 'How do I cancel a booking?' },
                  reply_answer: {
                    type: 'string',
                    example: 'Open My Bookings and click Cancel before check-in.',
                  },
                  answer: { type: 'string', description: 'Optional alias for reply_answer' },
                  boarding_id: { type: 'integer', nullable: true },
                  status: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive'], default: 'active' },
                  display_order: { type: 'integer', minimum: 0, default: 0 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'FAQ created successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/faqs/ask': {
      post: {
        tags: ['FAQs'],
        summary: '[Public / Any User] Submit an FAQ question with user email (optionally targeting a boarding house)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['topic'],
                properties: {
                  user_email: { type: 'string', format: 'email', example: 'student@example.com', description: 'Required for guests; defaults to logged-in user email if omitted' },
                  email: { type: 'string', format: 'email', description: 'Optional alias for user_email' },
                  topic: { type: 'string', maxLength: 255, example: 'Is parking available for a motorbike?' },
                  question: { type: 'string', maxLength: 255, description: 'Optional alias for topic' },
                  boarding_id: { type: 'integer', nullable: true, example: 1, description: 'Optional boarding house ID so the property landlord receives and answers the question' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'FAQ question submitted successfully' },
          400: { description: 'Validation error' },
          404: { description: 'Boarding house not found' },
        },
      },
    },
    '/api/faqs/{id}/reply': {
      patch: {
        tags: ['FAQs', 'Landlord', 'Admin'],
        summary: '[Landlord/Admin] Reply to a user FAQ question and send the reply to their user_email',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reply_answer'],
                properties: {
                  reply_answer: { type: 'string', example: 'Yes, covered motorbike parking is available free of charge.' },
                  answer: { type: 'string', description: 'Optional alias for reply_answer' },
                  publish: { type: 'boolean', default: true, description: 'If true, publishes status as answered; if false, keeps inactive while emailing the user' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Reply saved and email processed' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ or landlord profile not found' },
        },
      },
    },
    '/api/landlord/faqs': {
      get: {
        tags: ['Landlord', 'FAQs'],
        summary: '[Landlord] List FAQ questions for own boarding houses (and general unanswered FAQs)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive', 'all'], default: 'all' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'scope', in: 'query', schema: { type: 'string', enum: ['all', 'property_only'], default: 'all' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'Landlord FAQs fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/landlord/faqs/{id}/reply': {
      patch: {
        tags: ['Landlord', 'FAQs'],
        summary: '[Landlord] Reply to a user FAQ question via email (alias of PATCH /api/faqs/{id}/reply)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reply_answer'],
                properties: {
                  reply_answer: { type: 'string' },
                  answer: { type: 'string' },
                  publish: { type: 'boolean', default: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Reply saved and email processed' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ or landlord profile not found' },
        },
      },
    },
    '/api/faqs/{id}': {
      get: {
        tags: ['FAQs'],
        summary: '[Public] Get a single active FAQ by ID (admin can also view inactive)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'FAQ fetched successfully' },
          403: { description: 'Only active FAQs are publicly visible' },
          404: { description: 'FAQ not found' },
        },
      },
      patch: {
        tags: ['FAQs', 'Admin'],
        summary: '[Admin] Update an FAQ topic, reply_answer, status, or display_order',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  topic: { type: 'string', maxLength: 255 },
                  reply_answer: { type: 'string' },
                  answer: { type: 'string', description: 'Optional alias for reply_answer' },
                  status: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive'] },
                  display_order: { type: 'integer', minimum: 0 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'FAQ updated successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ not found' },
        },
      },
      delete: {
        tags: ['FAQs', 'Admin'],
        summary: '[Admin] Delete an FAQ item',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'FAQ deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ not found' },
        },
      },
    },
    '/api/admin/faqs': {
      get: {
        tags: ['Admin', 'FAQs'],
        summary: '[Admin] List all FAQs (active and inactive)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive', 'all'], default: 'all' } },
          { name: 'boarding_id', in: 'query', schema: { type: 'integer' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: { description: 'FAQs fetched successfully' },
          400: { description: 'Invalid query parameters' },
          403: { description: 'Forbidden' },
        },
      },
      post: {
        tags: ['Admin', 'FAQs'],
        summary: '[Admin] Create a new FAQ item (alias of POST /api/faqs)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['topic', 'reply_answer'],
                properties: {
                  topic: { type: 'string', maxLength: 255 },
                  reply_answer: { type: 'string' },
                  answer: { type: 'string' },
                  status: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive'], default: 'active' },
                  display_order: { type: 'integer', minimum: 0, default: 0 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'FAQ created successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/admin/faqs/{id}': {
      patch: {
        tags: ['Admin', 'FAQs'],
        summary: '[Admin] Update an FAQ item (alias of PATCH /api/faqs/{id})',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  topic: { type: 'string', maxLength: 255 },
                  reply_answer: { type: 'string' },
                  answer: { type: 'string' },
                  status: { type: 'string', enum: ['pending', 'answered', 'active', 'inactive'] },
                  display_order: { type: 'integer', minimum: 0 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'FAQ updated successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ not found' },
        },
      },
      delete: {
        tags: ['Admin', 'FAQs'],
        summary: '[Admin] Delete an FAQ item (alias of DELETE /api/faqs/{id})',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'FAQ deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'FAQ not found' },
        },
      },
    },
    '/api/rooms/{roomId}/images/{imageId}': {
      delete: {
        tags: ['Rooms'],
        summary: '[Landlord/Admin] Remove an image from a room and delete its file',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'imageId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: 'Room image deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Room or image not found' },
        },
      },
    },
    '/api/upload/rooms': {
      post: {
        tags: ['Upload'],
        summary: '[Landlord/Admin] Upload up to 10 room images and get image_ids array',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['images'],
                properties: {
                  images: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                    description: 'Up to 10 JPEG/PNG/WEBP/GIF image files (max 5 MB each)',
                  },
                  room_id: {
                    type: 'integer',
                    description: 'Optional; omit when uploading before room creation, then pass returned image_ids',
                  },
                  captions: {
                    type: 'string',
                    description: 'Optional JSON array of captions or single caption string',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Images uploaded successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Room images uploaded successfully' },
                    data: {
                      type: 'object',
                      properties: {
                        image_ids: {
                          type: 'array',
                          items: { type: 'integer' },
                          example: [1, 2],
                        },
                        images: {
                          type: 'array',
                          items: { type: 'object' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          400: { description: 'No files or invalid file type/size' },
          403: { description: 'Forbidden' },
        },
      },
    },
    '/api/upload/rooms/{imageId}': {
      delete: {
        tags: ['Upload'],
        summary: '[Landlord/Admin] Delete an uploaded image by image_id',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'imageId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Room image deleted successfully' },
          403: { description: 'Forbidden' },
          404: { description: 'Image not found' },
        },
      },
    },
  },
};

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const obj = (properties) => ({ type: 'object', properties });
const arrOf = (name) => ({ type: 'array', items: ref(name) });

const RESPONSE_DATA_MAP = {
  'GET /': obj({
    name: { type: 'string', example: 'BoardingLK Backend API' },
    health: { type: 'string', example: '/api/health' },
    docs: { type: 'string', example: '/api-docs' },
    openapi_json: { type: 'string', example: '/api-docs.json' },
  }),
  'POST /api/auth/logout': { type: 'object', nullable: true, example: null },
  'GET /api/users/landlords/{ownerId}': obj({
    landlord: obj({
      owner_id: { type: 'integer', example: 1 },
      full_name: { type: 'string', example: 'Nimal Silva' },
      phone: { type: 'string', example: '0719876543' },
      description: { type: 'string', nullable: true },
      active_boarding_houses: { type: 'integer', example: 2 },
      created_at: { type: 'string', format: 'date-time' },
    }),
  }),
  'GET /api/users/me': obj({ user: ref('UserObject') }),
  'PATCH /api/users/me': obj({ user: ref('UserObject') }),
  'DELETE /api/users/me': { type: 'object', nullable: true, example: null },
  'PATCH /api/users/me/password': { type: 'object', nullable: true, example: null },
  'GET /api/users': obj({ users: arrOf('UserObject'), pagination: ref('PaginationObject') }),
  'POST /api/users': obj({ user: ref('UserObject') }),
  'GET /api/users/{id}': obj({ user: ref('UserObject') }),
  'PATCH /api/users/{id}': obj({ user: ref('UserObject') }),
  'DELETE /api/users/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/users/customers': obj({ users: arrOf('UserObject'), pagination: ref('PaginationObject') }),
  'GET /api/users/landlords': obj({ users: arrOf('UserObject'), pagination: ref('PaginationObject') }),
  'PATCH /api/users/{id}/status': obj({ user: ref('UserObject') }),
  'PATCH /api/users/{id}/password': { type: 'object', nullable: true, example: null },
  'GET /api/listings': obj({
    listings: { type: 'array', items: ref('RoomObject') },
    filters_applied: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'GET /api/listings/rooms/{roomId}/availability': obj({
    room_id: { type: 'integer', example: 1 },
    room_number: { type: 'string', example: 'R101' },
    room_type: { type: 'string', example: 'Shared Room' },
    room_status: { type: 'string', example: 'available' },
    capacity: { type: 'integer', example: 2 },
    is_shared: { type: 'boolean', example: true },
    max_bookable_slots: { type: 'integer', example: 2 },
    occupied_slots: { type: 'integer', example: 1 },
    remaining_slots: { type: 'integer', example: 1 },
    locked_gender: { type: 'string', enum: ['male', 'female', 'mixed'], nullable: true, example: 'male' },
    requested_gender: { type: 'string', enum: ['male', 'female'], nullable: true, example: 'male' },
    gender_compatible: { type: 'boolean', example: true },
    check_in: { type: 'string', format: 'date', example: '2026-12-10' },
    check_out: { type: 'string', format: 'date', example: '2027-01-10' },
    available: { type: 'boolean', example: true },
    conflicting_bookings: { type: 'integer', example: 0 },
    overlapping_bookings_count: { type: 'integer', example: 1 },
  }),
  'GET /api/listings/{id}': obj({
    boarding_house: ref('BoardingHouseObject'),
    rooms: arrOf('RoomObject'),
  }),
  'GET /api/categories': obj({ categories: arrOf('CategoryObject'), pagination: ref('PaginationObject') }),
  'POST /api/categories': obj({ category: ref('CategoryObject') }),
  'GET /api/categories/{id}': obj({ category: ref('CategoryObject') }),
  'PATCH /api/categories/{id}': obj({ category: ref('CategoryObject') }),
  'DELETE /api/categories/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/plans': obj({ plans: arrOf('RentalPlanObject'), pagination: ref('PaginationObject') }),
  'POST /api/plans': obj({ plan: ref('RentalPlanObject') }),
  'GET /api/plans/category/{categoryId}': obj({
    category: ref('CategoryObject'),
    plans: arrOf('RentalPlanObject'),
    pagination: ref('PaginationObject'),
  }),
  'GET /api/plans/{id}': obj({ plan: ref('RentalPlanObject') }),
  'PATCH /api/plans/{id}': obj({ plan: ref('RentalPlanObject') }),
  'DELETE /api/plans/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/plans/{planId}/rooms': obj({
    plan: ref('RentalPlanObject'),
    room_rental_plans: arrOf('RoomRentalPlanObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/plans/{planId}/rooms': obj({
    room_rental_plan: ref('RoomRentalPlanObject'),
    room_rental_plans: arrOf('RoomRentalPlanObject'),
  }),
  'GET /api/room-rental-plans': obj({
    room_rental_plans: arrOf('RoomRentalPlanObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/room-rental-plans': obj({
    room_rental_plan: ref('RoomRentalPlanObject'),
    room_rental_plans: arrOf('RoomRentalPlanObject'),
  }),
  'GET /api/room-rental-plans/{id}': obj({ room_rental_plan: ref('RoomRentalPlanObject') }),
  'PATCH /api/room-rental-plans/{id}': obj({ room_rental_plan: ref('RoomRentalPlanObject') }),
  'DELETE /api/room-rental-plans/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/bookings': obj({ bookings: arrOf('BookingObject'), pagination: ref('PaginationObject') }),
  'POST /api/bookings': obj({ booking: ref('BookingObject'), invoice: ref('InvoiceObject') }),
  'GET /api/bookings/{id}': obj({ booking: ref('BookingObject') }),
  'PATCH /api/bookings/{id}/cancel': obj({ booking: ref('BookingObject') }),
  'GET /api/bookings/{id}/invoice': obj({
    booking_id: { type: 'integer', example: 1 },
    invoice: ref('InvoiceObject'),
    invoices: arrOf('InvoiceObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'POST /api/bookings/{id}/invoice': obj({ invoice: ref('InvoiceObject') }),
  'GET /api/invoices': obj({
    invoices: arrOf('InvoiceObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'POST /api/invoices': obj({ invoice: ref('InvoiceObject') }),
  'GET /api/invoices/customer': obj({
    invoices: arrOf('InvoiceObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'GET /api/invoices/landlord': obj({
    invoices: arrOf('InvoiceObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'GET /api/landlord/invoices': obj({
    invoices: arrOf('InvoiceObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'GET /api/invoices/{id}': obj({ invoice: ref('InvoiceObject') }),
  'PATCH /api/invoices/{id}': obj({ invoice: ref('InvoiceObject') }),
  'GET /api/reviews': obj({ reviews: arrOf('ReviewObject'), pagination: ref('PaginationObject') }),
  'POST /api/reviews': obj({ review: ref('ReviewObject') }),
  'GET /api/reviews/boarding/{boardingId}': obj({
    boarding: ref('BoardingHouseObject'),
    summary: { type: 'object' },
    reviews: arrOf('ReviewObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/reviews/{id}/status': obj({ review: ref('ReviewObject') }),
  'GET /api/boarding-houses/{boardingId}/reviews': obj({
    boarding: ref('BoardingHouseObject'),
    summary: { type: 'object' },
    reviews: arrOf('ReviewObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/boarding-houses/{boardingId}/reviews/{id}/status': obj({
    review: ref('ReviewObject'),
  }),
  'GET /api/landlord/reviews': obj({
    reviews: arrOf('ReviewObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/landlord/reviews/{id}/status': obj({ review: ref('ReviewObject') }),
  'GET /api/reviews/me': obj({ reviews: arrOf('ReviewObject'), pagination: ref('PaginationObject') }),
  'PATCH /api/reviews/{id}': obj({ review: ref('ReviewObject') }),
  'DELETE /api/reviews/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/boarding-houses': obj({
    boarding_houses: arrOf('BoardingHouseObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/boarding-houses': obj({ boarding_house: ref('BoardingHouseObject') }),
  'GET /api/boarding-houses/{id}': obj({ boarding_house: ref('BoardingHouseObject') }),
  'PATCH /api/boarding-houses/{id}': obj({ boarding_house: ref('BoardingHouseObject') }),
  'DELETE /api/boarding-houses/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/boarding-houses/{boardingId}/rooms': obj({
    boarding_house: ref('BoardingHouseObject'),
    rooms: arrOf('RoomObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/boarding-houses/{boardingId}/rooms': obj({ room: ref('RoomObject') }),
  'GET /api/rooms': obj({ rooms: arrOf('RoomObject'), pagination: ref('PaginationObject') }),
  'POST /api/rooms': obj({ room: ref('RoomObject') }),
  'GET /api/rooms/{id}': obj({ room: ref('RoomObject') }),
  'PATCH /api/rooms/{id}': obj({ room: ref('RoomObject') }),
  'DELETE /api/rooms/{id}': { type: 'object', nullable: true, example: null },
  'GET /api/rooms/{roomId}/plans': obj({
    room_id: { type: 'integer', example: 1 },
    room_number: { type: 'string', example: 'R101' },
    boarding_id: { type: 'integer', example: 1 },
    rental_plans: arrOf('RoomRentalPlanObject'),
  }),
  'POST /api/rooms/{roomId}/plans': obj({
    room_rental_plan: ref('RoomRentalPlanObject'),
    room_rental_plans: arrOf('RoomRentalPlanObject'),
  }),
  'PATCH /api/rooms/{roomId}/plans/{roomRentalPlanId}': obj({
    room_rental_plan: ref('RoomRentalPlanObject'),
  }),
  'DELETE /api/rooms/{roomId}/plans/{roomRentalPlanId}': {
    type: 'object',
    nullable: true,
    example: null,
  },
  'DELETE /api/rooms/{roomId}/images/{imageId}': { type: 'object', nullable: true, example: null },
  'GET /api/landlord/bookings': obj({
    bookings: arrOf('BookingObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/landlord/bookings/{bookingId}': obj({ booking: ref('BookingObject') }),
  'GET /api/admin/users': obj({ users: arrOf('UserObject'), pagination: ref('PaginationObject') }),
  'PATCH /api/admin/users/{id}/status': obj({ user: ref('UserObject') }),
  'GET /api/admin/boarding-houses/pending': obj({
    boarding_houses: arrOf('BoardingHouseObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/admin/boarding-houses/{id}/status': obj({
    boarding_house: ref('BoardingHouseObject'),
  }),
  'GET /api/web-reviews': obj({
    reviews: arrOf('WebReviewObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'POST /api/web-reviews': obj({ review: ref('WebReviewObject') }),
  'GET /api/web-reviews/me': obj({
    reviews: arrOf('WebReviewObject'),
    pagination: ref('PaginationObject'),
  }),
  'GET /api/web-reviews/{id}': obj({ review: ref('WebReviewObject') }),
  'PATCH /api/web-reviews/{id}': obj({ review: ref('WebReviewObject') }),
  'DELETE /api/web-reviews/{id}': obj({ web_review_id: { type: 'integer', example: 1 } }),
  'PATCH /api/web-reviews/{id}/status': obj({ review: ref('WebReviewObject') }),
  'GET /api/admin/web-reviews': obj({
    reviews: arrOf('WebReviewObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'GET /api/admin/web-reviews/pending': obj({
    reviews: arrOf('WebReviewObject'),
    summary: { type: 'object' },
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/admin/web-reviews/{id}/status': obj({ review: ref('WebReviewObject') }),
  'GET /api/faqs': obj({
    faqs: arrOf('FaqObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/faqs': obj({ faq: ref('FaqObject') }),
  'POST /api/faqs/ask': obj({
    faq: ref('FaqObject'),
    landlord_notification: { type: 'object' },
  }),
  'PATCH /api/faqs/{id}/reply': obj({
    faq: ref('FaqObject'),
    email_delivery: { type: 'object' },
  }),
  'GET /api/landlord/faqs': obj({
    faqs: arrOf('FaqObject'),
    pagination: ref('PaginationObject'),
  }),
  'PATCH /api/landlord/faqs/{id}/reply': obj({
    faq: ref('FaqObject'),
    email_delivery: { type: 'object' },
  }),
  'GET /api/faqs/{id}': obj({ faq: ref('FaqObject') }),
  'PATCH /api/faqs/{id}': obj({ faq: ref('FaqObject') }),
  'DELETE /api/faqs/{id}': obj({ faq_id: { type: 'integer', example: 1 } }),
  'GET /api/admin/faqs': obj({
    faqs: arrOf('FaqObject'),
    pagination: ref('PaginationObject'),
  }),
  'POST /api/admin/faqs': obj({ faq: ref('FaqObject') }),
  'PATCH /api/admin/faqs/{id}': obj({ faq: ref('FaqObject') }),
  'DELETE /api/admin/faqs/{id}': obj({ faq_id: { type: 'integer', example: 1 } }),
  'DELETE /api/upload/rooms/{imageId}': { type: 'object', nullable: true, example: null },
};

function enrichSwaggerResponses(spec) {
  for (const [routePath, pathItem] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      const key = `${method.toUpperCase()} ${routePath}`;
      const responses = operation.responses || {};

      if (operation.security && !responses[401]) {
        responses[401] = { description: 'Missing or invalid JWT authentication token' };
      }
      if (!responses[500] && !responses[501]) {
        responses[500] = { description: 'Internal server error' };
      }

      for (const [code, resDef] of Object.entries(responses)) {
        if (resDef.content) {
          continue;
        }
        const numeric = Number(code);
        if (numeric >= 200 && numeric < 300) {
          const dataSchema = RESPONSE_DATA_MAP[key] || { type: 'object', nullable: true };
          resDef.content = {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: dataSchema,
                  message: { type: 'string', example: resDef.description || 'Success' },
                },
              },
            },
          };
        } else {
          resDef.content = {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: {
                success: false,
                error: resDef.description || 'Request failed',
                message: resDef.description || 'Request failed',
              },
            },
          };
        }
      }

      operation.responses = responses;
    }

    // Document PUT aliases where routes support both PUT and PATCH
    if (
      [
        '/api/users/me',
        '/api/users/me/password',
        '/api/users/{id}',
        '/api/users/{id}/status',
        '/api/room-rental-plans/{id}',
      ].includes(routePath) &&
      pathItem.patch &&
      !pathItem.put
    ) {
      pathItem.put = {
        ...pathItem.patch,
        summary: pathItem.patch.summary.replace(/ \(also supports PUT\)/i, '') + ' (PUT)',
      };
    }
  }

  return spec;
}

module.exports = enrichSwaggerResponses(swaggerSpec);
