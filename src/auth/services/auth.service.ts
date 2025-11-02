import {
    Injectable,
    UnauthorizedException,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User } from '../schemas/user.schema';
import { RefreshToken } from '../schemas/refresh-token.schema';
import { Model, Types } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';

export interface Tokens {
    accessToken: string;
    refreshToken: string;
    user?: User;
}

@Injectable()
export class AuthService {
    constructor(
        @InjectModel(User.name) private userModel: Model<User>,
        @InjectModel(RefreshToken.name)
        private refreshTokenModel: Model<RefreshToken>,
        private jwtService: JwtService,
        private configService: ConfigService,
    ) { }

    async register(email: string, password: string, name: string) {
        const hashed = await bcrypt.hash(password, 10);
        const user = new this.userModel({ email, password: hashed, name });
        return user.save();
    }

    async login(email: string, password: string): Promise<Tokens> {
        const user = await this.userModel.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const tokens = await this.generateTokens((user as any)._id.toString(), user.email);
        await this.saveRefreshToken(user._id, tokens.refreshToken);
        return {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            user:user,
        };
    }

    async refresh(refreshToken: string): Promise<{ accessToken: string }> {
        const rt = await this.refreshTokenModel
            .findOne({ token: refreshToken, isRevoked: false })
            .populate('user');

        if (!rt || rt.expiresAt < new Date()) {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }

        const payload = this.jwtService.verify(refreshToken, {
            secret: this.configService.get('JWT_REFRESH_SECRET'),
        });

        const user = await this.userModel.findById(payload.sub);
        if (!user) throw new NotFoundException('User not found');

        const newAccessToken = this.jwtService.sign(
            { sub: user._id, email: user.email },
            {
                secret: this.configService.get('JWT_ACCESS_SECRET'),
                expiresIn: this.configService.get('JWT_ACCESS_EXP'),
            },
        );

        return { accessToken: newAccessToken };
    }

    async logout(refreshToken: string) {
        await this.refreshTokenModel.updateOne(
            { token: refreshToken },
            { isRevoked: true },
        );
    }

    async getUser(userId: string) {
        return {
            user: await this.userModel.findById(userId).select('-password')
        };
    }

    private async generateTokens(
        userId: string,
        email: string,
    ): Promise<Tokens> {
        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync(
                { sub: userId, email },
                {
                    secret: this.configService.get('JWT_ACCESS_SECRET'),
                    expiresIn: this.configService.get('JWT_ACCESS_EXP'),
                },
            ),
            this.jwtService.signAsync(
                { sub: userId },
                {
                    secret: this.configService.get('JWT_REFRESH_SECRET'),
                    expiresIn: this.configService.get('JWT_REFRESH_EXP'),
                },
            ),
        ]);

        return { accessToken, refreshToken };
    }

    private async saveRefreshToken(userId: any, token: string) {
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        const rt = new this.refreshTokenModel({
            token,
            user: userId,
            expiresAt,
        });

        await rt.save();
    }

    async findByEmail(email: string) {
        return this.userModel.findOne({ email });
    }

    async getTokens(userId: string): Promise<RefreshToken[]> {
        return this.refreshTokenModel.find({ user: new Types.ObjectId(userId), isRevoked: false });
    }

}